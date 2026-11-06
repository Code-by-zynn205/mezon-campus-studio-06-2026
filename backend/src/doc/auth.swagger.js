/**
 * @swagger
 * /api/auth/nonce:
 *   get:
 *     summary: Generate wallet nonce
 *     description: Generate a random nonce for MetaMask authentication.
 *     tags:
 *       - Auth
 *     parameters:
 *       - in: query
 *         name: address
 *         required: true
 *         schema:
 *           type: string
 *         example: 0xe341b3639303a6365D529932AE4750f5F81bb7aD
 *
 *     responses:
 *       200:
 *         description: Nonce generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Get nonce successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     nonce:
 *                       type: string
 *                       example: ea4004ca45f9e10324473f28d9eed130b46efee7c8e283ce1e67a83905bb22a6
 */

/**
 * @swagger
 * /api/auth/verify:
 *   post:
 *     summary: Verify MetaMask signature
 *     description: Verify wallet signature and return JWT.
 *     tags:
 *       - Auth
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - address
 *               - signature
 *             properties:
 *               address:
 *                 type: string
 *                 example: 0xe341b3639303a6365D529932AE4750f5F81bb7aD
 *               signature:
 *                 type: string
 *                 example: 0x4f5a8a....
 *
 *     responses:
 *       200:
 *         description: Login successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Verify successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                       example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 */
