import { Queue } from 'bullmq'
import { createRedisConnection } from '../../shared/utils/redis'

export const QUEUE_NAMES = {
  AI_ANALYSIS: 'ai-analysis',
  MATCH_SCORE: 'match-score',
  EMAIL: 'email',
} as const

export interface AIAnalysisJobData {
  analysisId: string;
  versionId: string;
  userId: string;
}

export interface MatchScoreJobData {
  matchId: string;
  versionId: string;
  jobDescId: string;
  userId: string;
}

export interface EmailJobData {
  to: string;
  subject: string;
  html: string;
}

export const aiAnalysisQueue = new Queue<AIAnalysisJobData>(QUEUE_NAMES.AI_ANALYSIS, {
  connection: createRedisConnection() as any,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
})

export const matchScoreQueue = new Queue<MatchScoreJobData>(QUEUE_NAMES.MATCH_SCORE, {
  connection: createRedisConnection() as any,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
})

export const emailQueue = new Queue<EmailJobData>(QUEUE_NAMES.EMAIL, {
  connection: createRedisConnection() as any,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 200 },
  },
})

export const queueService = {
  async enqueueAnalysis(data: AIAnalysisJobData) {
    return aiAnalysisQueue.add('analyze', data)
  },

  async enqueueMatch(data: MatchScoreJobData) {
    return matchScoreQueue.add('match', data)
  },

  async enqueueEmail(data: EmailJobData) {
    return emailQueue.add('send', data)
  },
}
