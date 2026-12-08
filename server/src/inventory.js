import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'

export const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, default: 'Farsan' },
  unit: { type: String, default: '250 gm' },
  price: { type: Number, default: 0 },
  opening: { type: Number, default: 0 },
  added: { type: Number, default: 0 },
  sold: { type: Number, default: 0 },
}, { timestamps: true })

export const Product = mongoose.models.Product || mongoose.model('Product', productSchema)

export const initialProducts = [
  ['खीरो', '250 gm', 55], ['टोक', '250 gm', 55], ['सादी नानखवाई', '250 gm', 80], ['खुरकुट नानखवाई', '250 gm', 110],
  ['टेसत नानखवाई', '250 gm', 120], ['मेथी गाठिया', '200 gm', 90], ['फाफड़ा गाठिया', '250 gm', 120], ['भावकारी गाठिया', '200 gm', 70],
  ['फुसकड़ी गाठिया', '200 gm', 80], ['तीखा गाठिया', '200 gm', 70], ['पापड़ी', '200 gm', 70], ['चवाण', '200 gm', 70],
  ['पानी पूरी', '1 Packet', 90], ['फल्की पूरी', '200 gm', 70], ['खाखरा जीरा', '200 gm', 70], ['खाखरा मेथी', '200 gm', 70],
  ['खाखरा कोषमिया मिर्च', '200 gm', 70], ['खाखरा मसाला', '200 gm', 70], ['लौकी सेव', '200 gm', 70], ['रतलामी सेव', '200 gm', 70],
  ['तकरी', '200 gm', 70], ['गठिया भुजु', '200 gm', 70], ['भाकरबड़ी भुजु', '200 gm', 70], ['मक्का सेव', '200 gm', 90],
  ['आलू चिप्स', '200 gm', 80], ['आलू भाकर चिप्स', '200 gm', 80], ['आलू भाकर बेनागल मिर्च', '200 gm', 80], ['आलू भाकर मैगी', '200 gm', 80],
  ['पेपर शीव गार मसाला', '1 Packet', 50], ['खस्ता कचोरी', '200 gm', 90], ['चूरमासाल मसाला', '200 gm', 70],
]

export const memoryProducts = initialProducts.map(([name, unit, price], index) => ({
  _id: `demo-${index + 1}`,
  name,
  unit,
  price,
  opening: 20,
  added: 0,
  sold: 0,
}))

export async function seedProducts() {
  if (await Product.countDocuments()) return
  await Product.insertMany(initialProducts.map(([name, unit, price]) => ({ name, unit, price })))
}

export function requireAuth(req, res, next) {
  const token = req.cookies.admin_token
  if (!token) return res.status(401).json({ message: 'Unauthorized' })

  try {
    jwt.verify(token, process.env.JWT_SECRET || 'development-only-change-this-secret')
    next()
  } catch {
    res.clearCookie('admin_token')
    return res.status(401).json({ message: 'Session expired' })
  }
}

export const inventoryRouter = express.Router()

inventoryRouter.get('/products', requireAuth, async (_req, res) => {
  if (mongoose.connection.readyState !== 1) return res.json({ products: memoryProducts })

  const products = await Product.find().sort({ createdAt: 1 })
  res.json({ products })
})

inventoryRouter.post('/products', requireAuth, async (req, res) => {
  const { name, unit = '250 gm', price = 0, opening = 0 } = req.body
  if (!name?.trim()) return res.status(400).json({ message: 'Product name is required' })
  if (mongoose.connection.readyState !== 1) {
    const product = { _id: `demo-${Date.now()}`, name: name.trim(), unit, price: Number(price), opening: Number(opening), added: 0, sold: 0 }
    memoryProducts.push(product)
    return res.status(201).json({ product })
  }
  const product = await Product.create({ name: name.trim(), unit, price, opening })
  res.status(201).json({ product })
})

inventoryRouter.patch('/products/:id', requireAuth, async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    const product = memoryProducts.find((item) => item._id === req.params.id)
    if (!product) return res.status(404).json({ message: 'Product not found' })
    const allowed = ['name', 'unit', 'price', 'opening', 'added', 'sold']
    for (const field of allowed) {
      if (req.body[field] !== undefined) product[field] = req.body[field]
    }
    return res.json({ product })
  }
  const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true })
  res.json({ product })
})

inventoryRouter.delete('/products/:id', requireAuth, async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    const index = memoryProducts.findIndex((item) => item._id === req.params.id)
    if (index === -1) return res.status(404).json({ message: 'Product not found' })
    memoryProducts.splice(index, 1)
    return res.json({ message: 'Product deleted' })
  }
  const result = await Product.findByIdAndDelete(req.params.id)
  if (!result) return res.status(404).json({ message: 'Product not found' })
  res.json({ message: 'Product deleted' })
})

inventoryRouter.post('/products/:id/stock', requireAuth, async (req, res) => {
  const { type, quantity } = req.body
  const amount = Number(quantity)
  if (!['add', 'sell'].includes(type) || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: 'Valid stock type and quantity are required' })
  }

  if (mongoose.connection.readyState !== 1) {
    const product = memoryProducts.find((item) => item._id === req.params.id)
    if (!product) return res.status(404).json({ message: 'Product not found' })
    if (type === 'add') product.added += amount
    else {
      const remaining = Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
      if (amount > remaining) return res.status(400).json({ message: 'Not enough stock available' })
      product.sold += amount
    }
    return res.json({ product })
  }

  const product = await Product.findById(req.params.id)
  if (!product) return res.status(404).json({ message: 'Product not found' })

  if (type === 'add') {
    product.added += amount
  } else {
    const remaining = Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
    if (amount > remaining) return res.status(400).json({ message: 'Not enough stock available' })
    product.sold += amount
  }

  await product.save()
  res.json({ product })
})
