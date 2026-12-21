import type { Prisma } from '@prisma/client'
import type { Project } from '../../src/entities/project/model/model.js'
import { validCustomObjectDef, validProject } from '../generated/project-validation.mjs'
import { CommunityError } from '../community/http.js'
import { idOf, record } from '../community/validation.js'

// Leaves room for the response envelope below the deployment response size limit.
export const MAX_PROFILE_BYTES = 3_900_000
const MAX_REVISION = 2_147_483_646
const invalid = 'Не удалось прочитать проект KartLab.'
const sessionChanged = 'Аккаунт изменился. Черновик остался на устройстве.'
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor'])
const invalidString = /[\u0000\uD800-\uDFFF]/u
export function profileIdOf(input: unknown) {
  const id = idOf(input)
  if (forbiddenKeys.has(id)) throw new CommunityError(400, 'Неверный идентификатор.')
  return id
}

function assertBoundedJson(input: unknown) {
  let total = 0
  function visit(value: unknown, depth: number) {
    if (++total > 200_000 || depth > 32) throw new CommunityError(400, 'Проект слишком сложный.')
    if (typeof value === 'string' && invalidString.test(value)) throw new CommunityError(400, invalid)
    if (typeof value === 'number' && !Number.isFinite(value)) throw new CommunityError(400, invalid)
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value)) {
      if (value.length > 10_000) throw new CommunityError(400, 'Проект слишком сложный.')
      for (const element of value) visit(element, depth + 1)
    } else {
      for (const [key, element] of Object.entries(value)) {
        if (forbiddenKeys.has(key) || invalidString.test(key)) throw new CommunityError(400, invalid)
        visit(element, depth + 1)
      }
    }
  }
  visit(input, 0)
}

function validateSnapshot(input: unknown, id: string): Prisma.InputJsonObject {
  assertBoundedJson(input)
  const { project: raw, customObjects, thumbnail } = record(input)
  const { storageRevision: _storageRevision, ...source } = record(raw)
  const project = source as unknown as Project
  try {
    if (project.id !== id || !Number.isFinite(project.date) ||
      typeof project.name !== 'string' || project.name.length > 500 ||
      (project.star !== undefined && typeof project.star !== 'boolean') ||
      (project.parts?.length ?? 0) > 2_000 || (project.objects?.length ?? 0) > 2_000 ||
      !validProject(project) || !validDefinitions(customObjects) ||
      (project.customDefs !== undefined && !validDefinitions(project.customDefs))) {
      throw new Error()
    }
  } catch {
    throw new CommunityError(400, invalid)
  }
  if (thumbnail !== undefined && (typeof thumbnail !== 'string' ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(thumbnail))) {
    throw new CommunityError(400, 'Неверный формат изображения проекта.')
  }
  return { project, customObjects, ...(thumbnail === undefined ? {} : { thumbnail }) } as unknown as Prisma.InputJsonObject
}

function validDefinitions(input: unknown) {
  if (!Array.isArray(input) || input.length > 250 || !input.every(validCustomObjectDef)) return false
  return new Set(input.map((item) => item.id)).size === input.length
}

export function ifOwner(ownerId: string, input: unknown, allowCreate: boolean) {
  const request = record(input)
  if (idOf(request.ownerId) !== ownerId) throw new CommunityError(409, sessionChanged)
  const { revision } = request
  if (typeof revision !== 'number' || !Number.isInteger(revision) ||
    revision < (allowCreate ? 0 : 1) || revision > MAX_REVISION) {
    throw new CommunityError(400, 'Неверная версия проекта.')
  }
  return { revision, snapshot: request.snapshot, mutationId: request.mutationId }
}

export function saveInput(ownerId: string, id: string, input: unknown) {
  const request = ifOwner(ownerId, input, true)
  const { mutationId } = request
  return {
    revision: request.revision,
    snapshot: validateSnapshot(request.snapshot, id),
    mutationId: mutationId === undefined ? null : idOf(mutationId),
  }
}
