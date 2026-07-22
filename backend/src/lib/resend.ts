import { Resend } from 'resend';
import { config } from '../shared/utils/config';

export const resend = new Resend(config.resend.apiKey || undefined);
