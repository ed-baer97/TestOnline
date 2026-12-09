import { api } from '../../api/index.js'
import { dropResource, useResource } from '../resource.js'

export function usePlatformStats(regionId) {
  return useResource(`platform-stats:${regionId || ''}`, () => api.platformStats(regionId || undefined))
}

export function useOrgStats(orgId) {
  return useResource(`org-stats:${orgId || ''}`, () => api.orgStats(orgId || undefined))
}

export function useLessonOrgPeople(lessonId, organizationId) {
  return useResource(
    `platform-stats-people:${lessonId}:${organizationId}`,
    () => api.lessonOrgPeople(lessonId, organizationId),
  )
}

export function dropStatsCache() {
  dropResource('platform-stats:')
  dropResource('platform-stats-people:')
  dropResource('org-stats:')
}
