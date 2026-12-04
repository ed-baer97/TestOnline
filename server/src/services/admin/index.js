// Сценарии админки: суперглавный ведёт регионы, админ региона — организации, админ организации — классы и тестируемых.
export { seedRegionCatalog } from './catalog.js'
export { dashboard } from './dashboard.js'
export { createDistrict, deleteDistrict, listDistricts } from './districts.js'
export { launchTargets, listLaunchQuizzes, privateAudience, quizForRoom } from './launch.js'
export { orgStats, platformStats } from './platformStats.js'
export { exportExistingLearners, exportLearnersWorkbook, importLearners, importLearnersList, learnersTemplate } from './learnersExcel.js'
export { createLearner, deleteLearner, learnerTargets, listLearners, updateLearner } from './learners.js'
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


