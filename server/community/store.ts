import { Prisma } from '@prisma/client'
import { db } from '../db.js'
import { CommunityError } from './http.js'
import type { publication } from './validation.js'

export const BUILD_PAGE_SIZE = 12
export const COMMENT_PAGE_SIZE = 25
export type Sort = 'latest' | 'top' | 'mine'

function summaryFields(viewer?: string) {
  return {
    id: true,
    authorId: true,
    author: { select: { name: true } },
    localProjectId: true,
    title: true,
    description: true,
    kind: true,
    createdAt: true,
    updatedAt: true,
    _count: { select: { likes: true, comments: true } },
    likes: { where: { userId: viewer ?? '' }, take: 1, select: { buildId: true } },
  } satisfies Prisma.BuildSelect
}

function presentSummary(row: Prisma.BuildGetPayload<{ select: ReturnType<typeof summaryFields> }>, viewer?: string) {
  const { authorId, _count, likes, localProjectId, ...publicFields } = row
  const isOwner = viewer === authorId
  return {
    ...publicFields, isOwner, localProjectId: isOwner ? localProjectId : null,
    likeCount: _count.likes, commentCount: _count.comments, liked: likes.length === 1,
  }
}

const commentFields = {
  id: true,
  authorId: true,
  author: { select: { name: true } },
  body: true,
  createdAt: true,
} satisfies Prisma.BuildCommentSelect

function presentComment(
  row: Prisma.BuildCommentGetPayload<{ select: typeof commentFields }>,
  isBuildOwner: boolean,
  viewer?: string,
) {
  const { authorId, ...publicFields } = row
  return { ...publicFields, canDelete: isBuildOwner || viewer === authorId }
}

export async function listBuilds(sort: Sort, page: number, viewer?: string, localProjectId?: string) {
  if (sort === 'mine' && !viewer) throw new CommunityError(401, 'Войдите в KartLab.')
  const orderBy: Prisma.BuildOrderByWithRelationInput[] = [
    ...(sort === 'top' ? [{ likes: { _count: 'desc' } } as const] : []),
    { [sort === 'mine' ? 'updatedAt' : 'createdAt']: 'desc' }, { id: 'desc' },
  ]
  const rows = await db().build.findMany({
    where: sort === 'mine' && viewer ? { authorId: viewer, localProjectId } : {},
    select: summaryFields(viewer),
    orderBy,
    skip: (page - 1) * BUILD_PAGE_SIZE,
    take: BUILD_PAGE_SIZE + 1,
  })
  return {
    builds: rows.slice(0, BUILD_PAGE_SIZE).map((row) => presentSummary(row, viewer)),
    page,
    hasMore: page < 100 && rows.length > BUILD_PAGE_SIZE,
  }
}

export async function getBuild(id: string, commentPage: number, viewer?: string) {
  const row = await db().build.findUniqueOrThrow({
    where: { id },
    select: {
      ...summaryFields(viewer),
      snapshot: true,
      comments: {
        select: commentFields,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (commentPage - 1) * COMMENT_PAGE_SIZE,
        take: COMMENT_PAGE_SIZE + 1,
      },
    },
  })
  const { comments, snapshot, ...fields } = row
  return {
    build: {
      ...presentSummary(fields, viewer),
      snapshot: {
        ...(snapshot as Prisma.JsonObject), id: row.id, name: row.title, date: row.updatedAt.getTime(),
      },
      comments: comments.slice(0, COMMENT_PAGE_SIZE).map((c) => presentComment(c, viewer === row.authorId, viewer)),
      commentPage,
      hasMoreComments: commentPage < 100 && comments.length > COMMENT_PAGE_SIZE,
    },
  }
}

const NOT_FOUND = 'Сборка не найдена или уже снята с публикации.'

export async function publishBuild(authorId: string, data: ReturnType<typeof publication>) {
  const { localProjectId, expected, ...fields } = data
  const select = summaryFields(authorId)
  const client = db()
  const conflict = () => new CommunityError(409, 'Публикация или аккаунт изменились. Обновите страницу.')
  if (expected) {
    if (expected.owner !== authorId) throw conflict()
    try {
      const row = expected.build
        ? await client.build.update({
            where: { id: expected.build.id, authorId, localProjectId, updatedAt: expected.build.updatedAt },
            data: { ...fields, updatedAt: new Date(Math.max(Date.now(), expected.build.updatedAt.getTime() + 1)) }, select,
          })
        : await client.build.create({ data: { authorId, localProjectId, ...fields }, select })
      return { build: presentSummary(row, authorId) }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2025', 'P2002'].includes(error.code)) throw conflict()
      throw error
    }
  }
  // Old clients still get one publication per author and project via native SQL upsert.
  const key = await client.build.upsert({
    where: { authorId_localProjectId: { authorId, localProjectId } },
    create: { authorId, localProjectId, ...fields }, update: fields, select: { id: true },
  })
  return { build: presentSummary(await client.build.findUniqueOrThrow({ where: key, select }), authorId) }
}

export async function unpublishBuild(id: string, authorId: string) {
  const removed = await db().build.deleteMany({ where: { id, authorId } })
  if (!removed.count) throw new CommunityError(404, NOT_FOUND)
}

export async function setLike(id: string, userId: string, liked: boolean) {
  return db().$transaction(async (client) => {
    if (liked) await client.buildLike.createMany({ data: { buildId: id, userId }, skipDuplicates: true })
    else await client.buildLike.deleteMany({ where: { buildId: id, userId } })
    const { _count } = await client.build.findUniqueOrThrow({
      where: { id },
      select: { _count: { select: { likes: true } } },
    })
    return { liked, likeCount: _count.likes }
  })
}

export async function addComment(id: string, authorId: string, body: string) {
  const row = await db().buildComment.create({ data: { buildId: id, authorId, body }, select: commentFields })
  return { comment: presentComment(row, false, authorId) }
}

export async function deleteComment(id: string, commentId: string, viewer: string) {
  const result = await db().buildComment.deleteMany({
    where: { id: commentId, buildId: id, OR: [{ authorId: viewer }, { build: { authorId: viewer } }] },
  })
  if (!result.count) throw new CommunityError(404, 'Комментарий не найден.')
}

const allowances = { publish: 5, comment: 8, write: 60, 'profile-project': 180 } as const

export async function consumeAllowance(userId: string, action: keyof typeof allowances) {
  const minute = Math.floor(Date.now() / 60_000)
  const limit = allowances[action]
  // One bounded row per user/action and one atomic UPSERT across invocations.
  const updated = await db().$executeRaw`
    INSERT INTO "WriteQuota" ("userId", "action", "minute", "count")
    VALUES (${userId}, ${action}, ${minute}, 1)
    ON CONFLICT ("userId", "action") DO UPDATE SET
      "minute" = GREATEST("WriteQuota"."minute", EXCLUDED."minute"),
      "count" = CASE WHEN "WriteQuota"."minute" < EXCLUDED."minute" THEN 1 ELSE "WriteQuota"."count" + 1 END
    WHERE "WriteQuota"."minute" < EXCLUDED."minute" OR "WriteQuota"."count" < ${limit}
  `
  if (!updated) throw new CommunityError(429, 'Слишком много действий. Попробуйте через минуту.')
}
