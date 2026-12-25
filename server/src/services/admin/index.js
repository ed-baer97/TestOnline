// Сценарии админки: суперглавный ведёт регионы и ведущих, админ региона — организации, админ организации — классы и тестируемых.
export { seedRegionCatalog } from './catalog.js'
export { dashboard } from './dashboard.js'
export { createDistrict, deleteDistrict, listDistricts } from './districts.js'
export { createHostAccount, deleteHostAccount, listHosts, updateHostAccount } from './hosts.js'
export { launchTargets, listLaunchQuizzes, privateAudience, quizForRoom } from './launch.js'
export { lessonOrgPeople, orgStats, platformStats } from './platformStats.js'
export { exportExistingLearners, exportLearnersWorkbook, importLearners, importLearnersList, learnersTemplate } from './learnersExcel.js'
export { importSchools, schoolsTemplate } from './schoolsExcel.js'
export { createLearner, deleteLearner, listLearners, updateLearner } from './learners.js'
export {
  createOrgAdmin,
  createOrganization,
  deleteOrgAdmin,
  deleteOrganization,
  listOrgAdmins,
  listOrganizations,
  updateOrgAdmin,
  updateOrganization,
} from './organizations.js'
export {
  createRegion,
  createRegionalAdmin,
  deleteRegion,
  deleteRegionalAdmin,
  listRegionalAdmins,
  listRegions,
  updateRegion,
  updateRegionalAdmin,
} from './regions.js'
export { createClass, createTrack, deleteClass, deleteTrack, structure, updateClass, updateTrack } from './structure.js'
export {
  createEmployee,
  createEmployeeGroup,
  deleteEmployee,
  deleteEmployeeGroup,
  listEmployeeGroups,
  listEmployees,
  updateEmployee,
  updateEmployeeGroup,
} from './employees.js'
export {
  employeesTemplate,
  exportEmployeesWorkbook,
  exportExistingEmployees,
  importEmployees,
  importEmployeesList,
} from './employeesExcel.js'
export { employeeStats } from './employeeStats.js'


