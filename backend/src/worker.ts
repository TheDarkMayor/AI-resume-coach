import { config } from './shared/utils/config'
import { logger } from './shared/utils/logger'
import { startAllWorkers } from './modules/queues/workers'

// Validate config at startup — fail fast before any worker starts
void config

logger.info('Starting BullMQ workers...')
startAllWorkers()
