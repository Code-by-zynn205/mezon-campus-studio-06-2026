/**
 * @swagger
 * /api/users/profile:
 *   get:
 *     tags: [Users]
 *     summary: Get current authenticated user profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: User profile }
 *   post:
 *     tags: [Users]
 *     summary: Update user / farmer profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Updated user profile }
 *
 * /api/ai/analyze:
 *   post:
 *     tags: [AI]
 *     summary: Analyze commercial or seed shrimp video/image with YOLO11s
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file: { type: string, format: binary }
 *               lotId: { type: integer }
 *               weight_kg: { type: number }
 *               shrimp_stage: { type: string, enum: [auto, commercial, seed] }
 *               axis: { type: string, enum: [auto, x, y] }
 *     responses:
 *       200: { description: AI grading result }
 *       422: { description: Zero shrimp detected }
 *
 * /api/lots:
 *   get:
 *     tags: [Lots]
 *     summary: List marketplace shrimp lots with filtering & pagination
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *       - in: query
 *         name: shrimp_type
 *         schema: { type: string }
 *       - in: query
 *         name: certification
 *         schema: { type: string }
 *       - in: query
 *         name: minPrice
 *         schema: { type: number }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: number }
 *       - in: query
 *         name: currency
 *         schema: { type: string }
 *       - in: query
 *         name: farmerId
 *         schema: { type: integer }
 *       - in: query
 *         name: status
 *         schema: { type: string }
 *       - in: query
 *         name: sortBy
 *         schema: { type: string, enum: [newest, priceAsc, priceDesc, weightDesc] }
 *     responses:
 *       200: { description: Paginated shrimp lots }
 *   post:
 *     tags: [Lots]
 *     summary: Create a new shrimp lot with media, PDF certificate, IPFS & AI analysis
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Lot created }
 *
 * /api/lots/{id}:
 *   get:
 *     tags: [Lots]
 *     summary: Get lot details including media, AI analysis, IPFS CID, blockchain proof & reviews
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Lot detail }
 *   put:
 *     tags: [Lots]
 *     summary: Update lot price, quantity, description or certification (Farmer owner)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Lot updated }
 *
 * /api/lots/{id}/blockchain:
 *   post:
 *     tags: [Lots]
 *     summary: Record and verify on-chain LotCreated transaction hash
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Blockchain proof recorded }
 *
 * /api/order:
 *   get:
 *     tags: [Orders]
 *     summary: Get current user's orders (from JWT, optional role/status filter)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: User orders }
 *   post:
 *     tags: [Orders]
 *     summary: Create a new B2B order
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Order created }
 *
 * /api/order/{id}:
 *   get:
 *     tags: [Orders]
 *     summary: Get order details by ID
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Order detail }
 *   put:
 *     tags: [Orders]
 *     summary: Update PENDING order quantity
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Order updated }
 *
 * /api/order/{id}/escrow:
 *   post:
 *     tags: [Orders]
 *     summary: Confirm escrow lock (accepts optional txHash)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Escrow locked }
 *
 * /api/order/{id}/ship:
 *   post:
 *     tags: [Orders]
 *     summary: Mark order as SHIPPING (Farmer)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Order shipped }
 *
 * /api/order/{id}/complete:
 *   post:
 *     tags: [Orders]
 *     summary: Release escrow & complete order (Buyer delivery confirmation or Farmer timelock claim)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Order completed }
 *
 * /api/order/{id}/refund:
 *   post:
 *     tags: [Orders]
 *     summary: Refund locked escrow & restore lot stock (Farmer or Admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Order refunded }
 *
 * /api/reviews:
 *   post:
 *     tags: [Reviews]
 *     summary: Submit buyer review for a COMPLETED order
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Review created }
 *
 * /api/reviews/lot/{lotId}:
 *   get:
 *     tags: [Reviews]
 *     summary: Get reviews and average rating for a lot
 *     responses:
 *       200: { description: Lot reviews }
 *
 * /api/admin/stats:
 *   get:
 *     tags: [Admin]
 *     summary: Get platform KPI analytics
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Admin stats }
 *
 * /api/admin/users:
 *   get:
 *     tags: [Admin]
 *     summary: Get paginated users
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated users }
 *
 * /api/admin/users/{id}/status:
 *   patch:
 *     tags: [Admin]
 *     summary: Lock or unlock a user account
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: User status updated }
 *
 * /api/admin/lots:
 *   get:
 *     tags: [Admin]
 *     summary: Get all lots (including DRAFT & HIDDEN)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated lots }
 *
 * /api/admin/lots/{id}/hide:
 *   put:
 *     tags: [Admin]
 *     summary: Toggle HIDDEN / LISTED visibility of a lot
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Lot visibility toggled }
 *
 * /api/admin/escrows:
 *   get:
 *     tags: [Admin]
 *     summary: Get escrow orders & dispute overview
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Paginated escrow orders }
 */
export {};
