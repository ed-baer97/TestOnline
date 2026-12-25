import express from 'express'
import {
  createClass,
  createDistrict,
  createEmployee,
  createEmployeeGroup,
  createHostAccount,
  createLearner,
  createOrgAdmin,
  createOrganization,
  createRegion,
  createRegionalAdmin,
  createTrack,
  dashboard,
  deleteClass,
  deleteDistrict,
  deleteEmployee,
  deleteEmployeeGroup,
  deleteHostAccount,
  deleteLearner,
  deleteOrgAdmin,
  deleteOrganization,
  deleteRegion,
  deleteRegionalAdmin,
  deleteTrack,
  employeeStats,
  employeesTemplate,
  exportEmployeesWorkbook,
  exportExistingEmployees,
  exportExistingLearners,
  exportLearnersWorkbook,
  importEmployees,
  importEmployeesList,
  importLearners,
  importLearnersList,
  importSchools,
  launchTargets,
  learnersTemplate,
  lessonOrgPeople,
  listDistricts,
  listEmployeeGroups,
  listEmployees,
  listHosts,
  listLaunchQuizzes,
  listLearners,
  listOrgAdmins,
  listOrganizations,
  listRegionalAdmins,
  listRegions,
  orgStats,
  platformStats,
  schoolsTemplate,
  seedRegionCatalog,
  structure,
  updateClass,
  updateEmployee,
  updateEmployeeGroup,
  updateHostAccount,
  updateLearner,
  updateOrgAdmin,
  updateOrganization,
  updateRegion,
  updateRegionalAdmin,
  updateTrack,
} from '../../../services/admin/index.js'
import { requireUser, route } from '../middleware.js'

export function registerAdminRoutes(app) {
  const guard = requireUser
  app.get('/api/admin/dashboard', guard, route(async (req, res) => {
    res.json(await dashboard(req.user))
  }))
  app.get('/api/admin/platform-stats', guard, route(async (req, res) => {
    const requested = typeof req.query.regionId === 'string' ? req.query.regionId : null
    res.json(await platformStats(req.user, requested || null))
  }))
  app.get('/api/admin/platform-stats/people', guard, route(async (req, res) => {
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : ''
    const organizationId = typeof req.query.organizationId === 'string' ? req.query.organizationId : ''
    res.json({ people: await lessonOrgPeople(req.user, lessonId, organizationId) })
  }))
  app.get('/api/admin/org-stats', guard, route(async (req, res) => {
    const requested = typeof req.query.organizationId === 'string' ? req.query.organizationId : null
    res.json(await orgStats(req.user, requested || null))
  }))
  app.post('/api/admin/catalog', guard, route(async (req, res) => {
    res.json(await seedRegionCatalog(req.user))
  }))
  app.get('/api/admin/districts', guard, route(async (req, res) => {
    res.json({ districts: await listDistricts(req.user) })
  }))
  app.post('/api/admin/districts', guard, route(async (req, res) => {
    res.status(201).json(await createDistrict(req.user, req.body || {}))
  }))
  app.delete('/api/admin/districts/:id', guard, route(async (req, res) => {
    await deleteDistrict(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/regions', guard, route(async (req, res) => {
    res.json({ regions: await listRegions(req.user) })
  }))
  app.post('/api/admin/regions', guard, route(async (req, res) => {
    res.status(201).json(await createRegion(req.user, req.body || {}))
  }))
  app.patch('/api/admin/regions/:id', guard, route(async (req, res) => {
    res.json(await updateRegion(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/regions/:id', guard, route(async (req, res) => {
    await deleteRegion(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/regional-admins', guard, route(async (req, res) => {
    res.json({ admins: await listRegionalAdmins(req.user) })
  }))
  app.post('/api/admin/regional-admins', guard, route(async (req, res) => {
    res.status(201).json(await createRegionalAdmin(req.user, req.body || {}))
  }))
  app.patch('/api/admin/regional-admins/:id', guard, route(async (req, res) => {
    res.json(await updateRegionalAdmin(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/regional-admins/:id', guard, route(async (req, res) => {
    await deleteRegionalAdmin(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/hosts', guard, route(async (req, res) => {
    const regionId = typeof req.query.regionId === 'string' ? req.query.regionId : null
    res.json({ hosts: await listHosts(req.user, regionId || null) })
  }))
  app.post('/api/admin/hosts', guard, route(async (req, res) => {
    res.status(201).json(await createHostAccount(req.user, req.body || {}))
  }))
  app.patch('/api/admin/hosts/:id', guard, route(async (req, res) => {
    res.json(await updateHostAccount(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/hosts/:id', guard, route(async (req, res) => {
    await deleteHostAccount(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/organizations', guard, route(async (req, res) => {
    res.json({ organizations: await listOrganizations(req.user) })
  }))
  app.get('/api/admin/organizations/template', guard, route(async (req, res) => {
    if (req.user.role !== 'regional') {
      res.status(403).json({ error: 'Недостаточно прав' })
      return
    }
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await schoolsTemplate(lang)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="shkoly-shablon.xlsx"')
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/organizations/import', guard, express.raw({ type: () => true, limit: '5mb' }), route(async (req, res) => {
    res.json(await importSchools(req.user, req.body))
  }))
  app.get('/api/admin/launch-targets', guard, route(async (req, res) => {
    res.json({ organizations: await launchTargets(req.user) })
  }))
  app.get('/api/admin/launch-quizzes', guard, route(async (req, res) => {
    res.json({ quizzes: await listLaunchQuizzes(req.user) })
  }))
  app.post('/api/admin/organizations', guard, route(async (req, res) => {
    res.status(201).json(await createOrganization(req.user, req.body || {}))
  }))
  app.patch('/api/admin/organizations/:id', guard, route(async (req, res) => {
    res.json(await updateOrganization(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/organizations/:id', guard, route(async (req, res) => {
    await deleteOrganization(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/org-admins', guard, route(async (req, res) => {
    res.json({ admins: await listOrgAdmins(req.user) })
  }))
  app.post('/api/admin/org-admins', guard, route(async (req, res) => {
    res.status(201).json(await createOrgAdmin(req.user, req.body || {}))
  }))
  app.patch('/api/admin/org-admins/:id', guard, route(async (req, res) => {
    res.json(await updateOrgAdmin(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/org-admins/:id', guard, route(async (req, res) => {
    await deleteOrgAdmin(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/structure', guard, route(async (req, res) => {
    res.json(await structure(req.user))
  }))
  app.post('/api/admin/tracks', guard, route(async (req, res) => {
    res.status(201).json(await createTrack(req.user, req.body || {}))
  }))
  app.patch('/api/admin/tracks/:id', guard, route(async (req, res) => {
    res.json(await updateTrack(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/tracks/:id', guard, route(async (req, res) => {
    await deleteTrack(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.post('/api/admin/classes', guard, route(async (req, res) => {
    res.status(201).json(await createClass(req.user, req.body || {}))
  }))
  app.patch('/api/admin/classes/:id', guard, route(async (req, res) => {
    res.json(await updateClass(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/classes/:id', guard, route(async (req, res) => {
    await deleteClass(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/learners', guard, route(async (req, res) => {
    res.json(await listLearners(req.user, req.query))
  }))
  app.get('/api/admin/learners/template', guard, route(async (req, res) => {
    if (req.user.role !== 'org') {
      res.status(403).json({ error: 'Недостаточно прав' })
      return
    }
    const mode = req.query.mode === 'fio' ? 'fio' : 'full'
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await learnersTemplate(mode, lang)
    const filename = mode === 'fio' ? 'spisok-fio-shablon.xlsx' : 'testiruemye-shablon.xlsx'
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/learners/import', guard, express.raw({ type: () => true, limit: '5mb' }), route(async (req, res) => {
    res.json(await importLearners(req.user, req.body, {
      classId: typeof req.query.classId === 'string' ? req.query.classId : null,
    }))
  }))
  app.post('/api/admin/learners/bulk', guard, express.json({ limit: '2mb' }), route(async (req, res) => {
    res.json(await importLearnersList(req.user, req.body || {}))
  }))
  app.get('/api/admin/learners/export', guard, route(async (req, res) => {
    const buffer = await exportExistingLearners(req.user, req.query)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="spisok-testiruemyh.xlsx"')
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/learners/export', guard, express.json({ limit: '5mb' }), route(async (req, res) => {
    const buffer = await exportLearnersWorkbook(req.user, req.body || {})
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="paroli-testiruemyh.xlsx"')
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/learners', guard, route(async (req, res) => {
    res.status(201).json(await createLearner(req.user, req.body || {}))
  }))
  app.patch('/api/admin/learners/:id', guard, route(async (req, res) => {
    res.json(await updateLearner(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/learners/:id', guard, route(async (req, res) => {
    await deleteLearner(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/employee-groups', guard, route(async (req, res) => {
    res.json({ groups: await listEmployeeGroups(req.user) })
  }))
  app.post('/api/admin/employee-groups', guard, route(async (req, res) => {
    res.status(201).json(await createEmployeeGroup(req.user, req.body || {}))
  }))
  app.patch('/api/admin/employee-groups/:id', guard, route(async (req, res) => {
    res.json(await updateEmployeeGroup(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/employee-groups/:id', guard, route(async (req, res) => {
    await deleteEmployeeGroup(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/employees', guard, route(async (req, res) => {
    res.json(await listEmployees(req.user, req.query))
  }))
  app.get('/api/admin/employees/template', guard, route(async (req, res) => {
    if (req.user.role !== 'regional') {
      res.status(403).json({ error: 'Недостаточно прав' })
      return
    }
    const mode = req.query.mode === 'fio' ? 'fio' : 'full'
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await employeesTemplate(mode, lang)
    const filename = mode === 'fio' ? 'sotrudniki-fio-shablon.xlsx' : 'sotrudniki-shablon.xlsx'
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/employees/import', guard, express.raw({ type: () => true, limit: '5mb' }), route(async (req, res) => {
    res.json(await importEmployees(req.user, req.body, {
      employeeGroupId: typeof req.query.employeeGroupId === 'string' ? req.query.employeeGroupId : null,
    }))
  }))
  app.post('/api/admin/employees/bulk', guard, express.json({ limit: '2mb' }), route(async (req, res) => {
    res.json(await importEmployeesList(req.user, req.body || {}))
  }))
  app.get('/api/admin/employees/export', guard, route(async (req, res) => {
    const buffer = await exportExistingEmployees(req.user, req.query)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="spisok-sotrudnikov.xlsx"')
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/employees/export', guard, express.json({ limit: '5mb' }), route(async (req, res) => {
    const buffer = await exportEmployeesWorkbook(req.user, req.body || {})
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename="paroli-sotrudnikov.xlsx"')
    res.send(Buffer.from(buffer))
  }))
  app.post('/api/admin/employees', guard, route(async (req, res) => {
    res.status(201).json(await createEmployee(req.user, req.body || {}))
  }))
  app.patch('/api/admin/employees/:id', guard, route(async (req, res) => {
    res.json(await updateEmployee(req.user, req.params.id, req.body || {}))
  }))
  app.delete('/api/admin/employees/:id', guard, route(async (req, res) => {
    await deleteEmployee(req.user, req.params.id)
    res.json({ ok: true })
  }))
  app.get('/api/admin/employee-stats', guard, route(async (req, res) => {
    const requested = typeof req.query.regionId === 'string' ? req.query.regionId : null
    res.json(await employeeStats(req.user, requested || null))
  }))
}
