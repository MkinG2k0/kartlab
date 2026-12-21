import type { IncomingMessage, ServerResponse } from 'node:http'
import { signInRequest } from '../../server/auth/http.js'

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return signInRequest(req, res, 'telegram')
}
