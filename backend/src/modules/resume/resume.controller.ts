import { Request, Response, NextFunction } from 'express'
import { resumeService } from './resume.service'
import { sendSuccess } from '../../shared/utils/response'
import { AuthenticatedRequest } from '../../shared/middleware/authenticate'

export const resumeController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const result = await resumeService.listResumes(id, req.query as Record<string, unknown>)
      sendSuccess(res, { resumes: result.resumes }, 200, result.pagination)
    } catch (err) { next(err) }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const resume = await resumeService.createResume(id, req.body)
      sendSuccess(res, resume, 201)
    } catch (err) { next(err) }
  },

  async getOne(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const resume = await resumeService.getResume(id, req.params['resumeId']!)
      sendSuccess(res, resume)
    } catch (err) { next(err) }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const resume = await resumeService.updateResume(id, req.params['resumeId']!, req.body)
      sendSuccess(res, resume)
    } catch (err) { next(err) }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      await resumeService.deleteResume(id, req.params['resumeId']!)
      sendSuccess(res, { message: 'Resume deleted' })
    } catch (err) { next(err) }
  },

  async listVersions(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const result = await resumeService.listVersions(id, req.params['resumeId']!, req.query as Record<string, unknown>)
      sendSuccess(res, { versions: result.versions }, 200, result.pagination)
    } catch (err) { next(err) }
  },

  async uploadVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const file = req.file
      if (!file) {
        return next(require('../../shared/errors/AppError').AppError.badRequest('No file uploaded'))
      }
      const version = await resumeService.uploadVersion(id, req.params['resumeId']!, file)
      sendSuccess(res, version, 201)
    } catch (err) { next(err) }
  },

  async getVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const version = await resumeService.getVersion(id, req.params['resumeId']!, req.params['versionId']!)
      sendSuccess(res, version)
    } catch (err) { next(err) }
  },

  async deleteVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      await resumeService.deleteVersion(id, req.params['resumeId']!, req.params['versionId']!)
      sendSuccess(res, { message: 'Version deleted' })
    } catch (err) { next(err) }
  },
}
