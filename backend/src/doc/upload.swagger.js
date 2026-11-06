/**
 * @swagger
 * tags:
 *   name: Upload
 *   description: File Upload APIs
 */

/**
 * @swagger
 * /api/upload:
 *   post:
 *     summary: Upload multiple files
 *     description: Upload up to 10 files to Pinata IPFS.
 *     tags:
 *       - Upload
 *
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - files
 *             properties:
 *               files:
 *                 type: array
 *                 maxItems: 10
 *                 items:
 *                   type: string
 *                   format: binary
 *
 *     responses:
 *       200:
 *         description: Upload successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *
 *                 message:
 *                   type: string
 *                   example: Upload file success
 *
 *                 data:
 *                   type: object
 *                   properties:
 *                     uploaded:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           cid:
 *                             type: string
 *                             example: bafybeidxxxxxxxx
 *
 *                           url:
 *                             type: string
 *                             example: https://gateway.mypinata.cloud/ipfs/bafy...
 *
 *                           name:
 *                             type: string
 *                             example: shrimp.jpg
 *
 *                           size:
 *                             type: integer
 *                             example: 203948
 *
 *                     failed:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           name:
 *                             type: string
 *                             example: video.mp4
 *
 *                           reason:
 *                             type: string
 *                             example: Network Error
 *
 *       400:
 *         description: Invalid request
 *
 *       500:
 *         description: Internal server error
 */
