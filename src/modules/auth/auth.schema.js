const { z } = require('zod');
const { nonEmptyText } = require('../../common/utils/schema-helpers');
const email = z.string().trim().email().max(254);

const registerBody = z.object({
  name: nonEmptyText.max(100),
  email,
  password: z.string().min(8).max(128),
  role: z.literal('User').optional(),
}).strict();

const loginBody = z.object({
  email,
  password: z.string().min(1).max(128),
}).strict();

const forgotPasswordBody = z.object({ email }).strict();
const resetPasswordBody = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().min(8).max(72).refine(
    (password) => Buffer.byteLength(password, 'utf8') <= 72,
    'Password must be at most 72 bytes'
  ),
}).strict();

module.exports = { loginBody, registerBody, forgotPasswordBody, resetPasswordBody };
