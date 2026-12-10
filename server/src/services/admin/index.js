// Сценарии админки: суперглавный ведёт регионы, админ региона — организации, админ организации — классы и тестируемых.
export { seedRegionCatalog } from './catalog.js'
export { dashboard } from './dashboard.js'
export { createDistrict, deleteDistrict, listDistricts } from './districts.js'
export { launchTargets, listLaunchQuizzes, privateAudience, quizForRoom } from './launch.js'
export { lessonOrgPeople, orgStats, platformStats } from './platformStats.js'
export { exportExistingLearners, exportLearnersWorkbook, importLearners, importLearnersList, learnersTemplate } from './learnersExcel.js'
export { importSchools, schoolsTemplate } from './schoolsExcel.js'
export { createLearner, deleteLearner, learnerTargets, listLearners, updateLearner } from './learners.js'
export {
  approveOrgAdminRequest,
  createOrgAdmin,
  createOrganization,
  deleteOrgAdmin,
  deleteOrganization,
  listOrgAdmins,
  listOrgRequests,
  listOrganizations,
  rejectOrgAdminRequest,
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


