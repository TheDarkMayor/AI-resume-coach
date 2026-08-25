import { Router } from 'express'
import { resumeController } from './resume.controller'
import { authenticate } from '../../shared/middleware/authenticate'
import { validate } from '../../shared/middleware/validate'
import { csrfProtection } from '../../shared/middleware/csrfProtection'
import { requireResumeQuota } from '../../shared/middleware/subscriptionGuard'
import { auditLog } from '../../shared/middleware/auditLog'
import { upload } from './upload.config'
import { createResumeSchema, updateResumeSchema, resumeIdSchema, versionIdSchema } from './resume.schema'

const router = Router()

// All resume routes require authentication
router.use(authenticate)

router.get('/', resumeController.list)

router.post(
  '/',
  csrfProtection,
  requireResumeQuota,
  validate(createResumeSchema),
  auditLog({ action: 'resume.create', entity: 'Resume' }),
  resumeController.create,
)

router.get('/:resumeId', validate(resumeIdSchema, 'params'), resumeController.getOne)

router.patch(
  '/:resumeId',
  csrfProtection,
  validate(resumeIdSchema, 'params'),
  validate(updateResumeSchema),
  resumeController.update,
)

router.delete(
  '/:resumeId',
  csrfProtection,
  validate(resumeIdSchema, 'params'),
  auditLog({ action: 'resume.delete', entity: 'Resume', getEntityId: (req) => req.params['resumeId'] }),
  resumeController.remove,
)

// Version routes
router.get('/:resumeId/versions', validate(resumeIdSchema, 'params'), resumeController.listVersions)

router.post(
  '/:resumeId/versions',
  csrfProtection,
  validate(resumeIdSchema, 'params'),
  upload.single('file'),
  auditLog({ action: 'resume.version.upload', entity: 'ResumeVersion' }),
  resumeController.uploadVersion,
)

router.get(
  '/:resumeId/versions/:versionId',
  validate(versionIdSchema, 'params'),
  resumeController.getVersion,
)

router.delete(
  '/:resumeId/versions/:versionId',
  csrfProtection,
  validate(versionIdSchema, 'params'),
  auditLog({ action: 'resume.version.delete', entity: 'ResumeVersion', getEntityId: (req) => req.params['versionId'] }),
  resumeController.deleteVersion,
)

export { router as resumeRouter }
