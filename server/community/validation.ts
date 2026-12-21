import type { BuildKind, Prisma } from '@prisma/client'
import type { Project } from '../../src/entities/project/model/model.js'
import { validProject, validateCustomObjectDefDetailed, validCustomObjectDef } from '../generated/project-validation.mjs'
import { CommunityError } from './http.js'

export const MAX_SNAPSHOT_BYTES = 1_000_000
export const MAX_PUBLICATION_BYTES = MAX_SNAPSHOT_BYTES + 100_000

const invalidProject = 'Не удалось проверить модель KartLab.'
const idPattern = /^[a-zA-Z0-9_-]{1,128}$/
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor'])
const portableKeys = [
  'id', 'name', 'date', 'parts', 'objects', 'groups', 'joints', 'pins', 'measurements', 'links', 'customDefs',
] as const

export function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new CommunityError(400, 'Ожидается объект JSON.')
  }
  return value as Record<string, unknown>
}

export function idOf(value: unknown): string {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new CommunityError(400, 'Неверный идентификатор.')
  return value
}

export function pageOf(value: string | null, maximum = 100): number {
  if (value === null) return 1
  if (!/^\d{1,4}$/.test(value) || Number(value) < 1 || Number(value) > maximum) {
    throw new CommunityError(400, 'Неверный номер страницы.')
  }
  return Number(value)
}

function cleanText(value: unknown, limit: number, field: string): string {
  if (typeof value !== 'string') throw new CommunityError(400, 'Нужно заполнить поле «' + field + '».')
  const result = value.trim().replace(/\r\n?/g, '\n')
  if (!result || result.length > limit || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(result)) {
    throw new CommunityError(400, 'Проверьте поле «' + field + '» (до ' + limit + ' символов).')
  }
  return result
}

export function commentBody(input: unknown): string {
  return cleanText(record(input).body, 2_000, 'Комментарий')
}

export function likeBody(input: unknown): boolean {
  const liked = record(input).liked
  if (typeof liked !== 'boolean') throw new CommunityError(400, 'Не указано состояние лайка.')
  return liked
}

function assertSafeShape(value: unknown) {
  let total = 0
  function visit(item: unknown, level: number) {
    if (++total > 80_000 || level > 32) throw new CommunityError(400, 'Модель слишком сложная.')
    if (typeof item === 'number' && (!Number.isFinite(item) || Math.abs(item) > 1e15)) {
      throw new CommunityError(400, invalidProject)
    }
    if (typeof item === 'string' && item.includes('\u0000')) throw new CommunityError(400, invalidProject)
    if (item === null || typeof item !== 'object') return
    if (Array.isArray(item)) {
      if (item.length > 10_000) throw new CommunityError(400, 'Модель слишком сложная.')
      item.forEach((element) => visit(element, level + 1))
      return
    }
    for (const [key, element] of Object.entries(item)) {
      if (forbiddenKeys.has(key) || key.includes('\u0000')) throw new CommunityError(400, invalidProject)
      visit(element, level + 1)
    }
  }
  visit(value, 0)
}

function snapshotOf(input: unknown, localProjectId: string): Prisma.InputJsonObject {
  const source = record(input)
  const snapshot = Object.fromEntries(portableKeys.filter((key) => Object.hasOwn(source, key)).map((key) => [key, source[key]]))
  assertSafeShape(snapshot)
  if (Buffer.byteLength(JSON.stringify(snapshot)) > MAX_SNAPSHOT_BYTES) {
    throw new CommunityError(413, 'Модель превышает 1 МБ.')
  }
  const project = snapshot as unknown as Project
  try {
    if (project.id !== localProjectId || typeof project.date !== 'number' ||
        typeof project.name !== 'string' || project.name.length > 500 ||
        (project.parts?.length ?? 0) > 1_000 || (project.objects?.length ?? 0) > 1_000 ||
        (project.customDefs?.length ?? 0) > 80 || !validProject(project)) {
      throw new Error('invalid project')
    }
    const templates = new Set<string>()
    for (const template of project.customDefs ?? []) {
      if (!validCustomObjectDef(template) || templates.has(template.id) || validateCustomObjectDefDetailed(template)) {
        throw new Error('invalid template')
      }
      templates.add(template.id)
    }
    if (project.objects?.some((object) => object.type === 'custom' && !templates.has(object.customId ?? ''))) {
      throw new CommunityError(400, 'В сборке отсутствует шаблон пользовательской детали.')
    }
  } catch (error) {
    if (error instanceof CommunityError) throw error
    throw new CommunityError(400, invalidProject)
  }
  return snapshot as Prisma.InputJsonObject
}

type Expected = { owner: string; build: { id: string; updatedAt: Date } | null }
function expectedTarget(input: unknown): Expected | undefined {
  if (input === undefined) return undefined // Existing clients use the original upsert API.
  const target = record(input)
  const owner = idOf(target.owner)
  if (target.build === null) return { owner, build: null }
  const build = record(target.build)
  if (typeof build.updatedAt !== 'string' || build.updatedAt.length !== 24) {
    throw new CommunityError(400, 'Неверная версия публикации.')
  }
  const updatedAt = new Date(build.updatedAt)
  if (!Number.isFinite(updatedAt.getTime()) || updatedAt.toISOString() !== build.updatedAt) {
    throw new CommunityError(400, 'Неверная версия публикации.')
  }
  return { owner, build: { id: idOf(build.id), updatedAt } }
}

export function publication(input: unknown): { expected?: Expected; localProjectId: string; kind: BuildKind; title: string; description: string; snapshot: Prisma.InputJsonObject } {
  const object = record(input)
  const localProjectId = idOf(object.localProjectId)
  const { kind } = object
  if (kind !== 'kart' && kind !== 'buggy') throw new CommunityError(400, 'Выберите тип сборки.')
  return {
    localProjectId,
    expected: expectedTarget(object.expected),
    kind,
    title: cleanText(object.title, 100, 'Название'),
    description: cleanText(object.description, 16_000, 'Описание'),
    snapshot: snapshotOf(object.snapshot, localProjectId),
  }
}
