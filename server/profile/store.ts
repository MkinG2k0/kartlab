import { createHash } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { CommunityError } from '../community/http.js'
import { db } from '../db.js'
import { MAX_PROFILE_BYTES } from './validation.js'

const fields = { id: true, revision: true, updatedAt: true, snapshot: true } as const
const MAX_ACTIVE_PROJECTS = 200
const MAX_HISTORY_KEYS = 20_000
export const MAX_ACCOUNT_BYTES = 100_000_000

const notFound = () => new CommunityError(404, 'Проект не найден.')
const conflict = () => new CommunityError(409, 'Версия проекта на сервере изменилась.')

export async function listProjects(ownerId: string, after?: string) {
  const rows = await db().profileProject.findMany({
    where: { ownerId, deletedAt: null, ...(after === undefined ? {} : { id: { gt: after } }) },
    orderBy: { id: 'asc' },
    take: 7,
    select: fields,
  })
  const projects: typeof rows = []
  let size = 0
  for (const row of rows.slice(0, 6)) {
    const bytes = Buffer.byteLength(JSON.stringify(row)) + 1
    if (projects.length && size + bytes > MAX_PROFILE_BYTES) break
    projects.push(row)
    size += bytes
  }
  return { ownerId, projects, nextCursor: projects.length < rows.length ? projects.at(-1)!.id : null }
}

export async function getProject(ownerId: string, id: string) {
  const project = await db().profileProject.findFirst({
    where: { ownerId, id, deletedAt: null },
    select: fields,
  })
  if (!project) throw notFound()
  return { ownerId, project }
}

export async function saveProject(ownerId: string, id: string, revision: number,
  snapshot: Prisma.InputJsonObject, mutationId: string | null) {
  const payload = JSON.stringify(snapshot, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : value)
  const snapshotBytes = Buffer.byteLength(payload)
  const lastPayloadDigest = mutationId ? createHash('sha256').update(payload).digest('hex') : null
  const data = { snapshot, snapshotBytes, lastMutation: mutationId, lastPayloadDigest }
  const key = { ownerId_id: { ownerId, id } }
  return db().$transaction(async (client) => {
    // All write quota checks for one account are serialized in PostgreSQL.
    // NO KEY UPDATE permits foreign-key checks from related session/quota rows.
    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User" WHERE "id" = ${ownerId} FOR NO KEY UPDATE
    `
    if (!locked.length) throw new CommunityError(401, 'Войдите в KartLab.')
    const row = await client.profileProject.findUnique({
      where: key,
      select: { ...fields, lastMutation: true, lastPayloadDigest: true, snapshotBytes: true, deletedAt: true },
    })
    if (row) {
      // A retry after a dropped response may be acknowledged only if it is
      // still the latest write and the snapshot is exactly the same.
      const { lastMutation, lastPayloadDigest: previousDigest, deletedAt, snapshotBytes: _bytes, ...project } = row
      if (mutationId && mutationId === lastMutation && !deletedAt && project.revision === revision + 1 &&
          previousDigest === lastPayloadDigest) {
        return { ownerId, project }
      }
      if (deletedAt || row.revision !== revision) throw conflict()
    } else if (revision !== 0) throw notFound()

    const used = await client.profileProject.aggregate({
      where: { ownerId }, _count: { _all: true }, _sum: { snapshotBytes: true },
    })
    if ((used._sum.snapshotBytes ?? 0) - (row?.snapshotBytes ?? 0) + snapshotBytes > MAX_ACCOUNT_BYTES) {
      throw new CommunityError(507, 'В профиле закончилось место. Освободите место или сохраните проект локально.')
    }
    if (!row) {
      if (used._count._all >= MAX_HISTORY_KEYS) throw new CommunityError(507, 'Достигнут предел проектов профиля.')
      if (await client.profileProject.count({ where: { ownerId, deletedAt: null } }) >= MAX_ACTIVE_PROJECTS) {
        throw new CommunityError(507, 'В профиле уже 200 проектов. Удалите ненужные или сохраните новый локально.')
      }
      const project = await client.profileProject.create({ data: { id, ownerId, ...data }, select: fields })
      return { ownerId, project }
    }
    try {
      const project = await client.profileProject.update({
        where: { ...key, revision, deletedAt: null },
        data: { ...data, revision: { increment: 1 } },
        select: fields,
      })
      return { ownerId, project }
    } catch (error) {
      // A simultaneous delete may have won the revision check after our read.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') throw conflict()
      throw error
    }
  })
}

export async function deleteProject(ownerId: string, id: string, revision: number) {
  const client = db()
  const removed = await client.profileProject.updateMany({
    where: { ownerId, id, revision, deletedAt: null },
    data: { snapshot: Prisma.DbNull, snapshotBytes: 0, lastMutation: null, lastPayloadDigest: null, deletedAt: new Date(), revision: { increment: 1 } },
  })
  if (removed.count) return
  const current = await client.profileProject.findUnique({
    where: { ownerId_id: { ownerId, id } },
    select: { deletedAt: true, revision: true },
  })
  if (!current) throw notFound()
  if (current.deletedAt && current.revision === revision + 1) return
  throw conflict()
}
