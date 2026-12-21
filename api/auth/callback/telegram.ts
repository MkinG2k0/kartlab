import type { IncomingMessage, ServerResponse } from 'node:http'
import { callbackRequest } from '../../../server/auth/http.js'

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return callbackRequest(req, res, 'telegram')
}
