import express from 'express'
import mongoose from 'mongoose'
import { requireAuth, Product } from './inventory.js'

const billItemSchema = new mongoose.Schema({
  productId: String,
  name: { type: String, required: true },
  unit: String,
  quantity: { type: Number, required: true, min: 0.01 },
  price: { type: Number, required: true, min: 0 },
  amount: { type: Number, required: true, min: 0 },
}, { _id: false })

const billSchema = new mongoose.Schema({
  billNumber: { type: String, required: true, unique: true },
  customerName: { type: String, required: true, trim: true },
  date: { type: Date, default: Date.now },
  items: { type: [billItemSchema], required: true },
  total: { type: Number, required: true, min: 0 },
}, { timestamps: true })

export const Bill = mongoose.models.Bill || mongoose.model('Bill', billSchema)

const memoryBills = []
export const billingRouter = express.Router()

function remainingStock(product) {
  return Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
}

async function nextBillNumber() {
  if (mongoose.connection.readyState === 1) {
    const count = await Bill.countDocuments()
    return `BH-${String(count + 1).padStart(4, '0')}`
  }
  return `BH-${String(memoryBills.length + 1).padStart(4, '0')}`
}

billingRouter.get('/bills', requireAuth, async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ bills: memoryBills })
  }
  const bills = await Bill.find().sort({ createdAt: -1 }).limit(100)
  res.json({ bills })
})

billingRouter.post('/bills', requireAuth, async (req, res) => {
  const customerName = String(req.body.customerName || '').trim()
  const items = Array.isArray(req.body.items) ? req.body.items : []

  if (!customerName) return res.status(400).json({ message: 'Customer name is required' })
  if (!items.length) return res.status(400).json({ message: 'Add at least one item' })

  const normalizedItems = []

  if (mongoose.connection.readyState !== 1) {
    const { memoryProducts } = await import('./inventory.js')
    for (const item of items) {
      const quantity = Number(item.quantity)
      const product = memoryProducts.find((entry) => entry._id === item.productId)
      if (!product) return res.status(404).json({ message: 'Product not found' })
      if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ message: 'Quantity must be greater than zero' })
      if (quantity > remainingStock(product)) return res.status(400).json({ message: `Not enough stock for ${product.name}` })

      const price = Number(item.price ?? product.price)
      normalizedItems.push({ productId: product._id, name: product.name, unit: product.unit, quantity, price, amount: quantity * price })
      product.sold += quantity
    }

    const bill = {
      _id: `bill-${Date.now()}`,
      billNumber: await nextBillNumber(),
      customerName,
      date: new Date(),
      items: normalizedItems,
      total: normalizedItems.reduce((sum, item) => sum + item.amount, 0),
    }
    memoryBills.unshift(bill)
    return res.status(201).json({ bill })
  }

  for (const item of items) {
    const quantity = Number(item.quantity)
    const product = await Product.findById(item.productId)
    if (!product) return res.status(404).json({ message: 'Product not found' })
    if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ message: 'Quantity must be greater than zero' })

    const available = Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
    if (quantity > available) return res.status(400).json({ message: `Not enough stock for ${product.name}` })

    const price = Number(item.price ?? product.price)
    normalizedItems.push({ productId: String(product._id), name: product.name, unit: product.unit, quantity, price, amount: quantity * price })
  }

  const bill = await Bill.create({
    billNumber: await nextBillNumber(),
    customerName,
    items: normalizedItems,
    total: normalizedItems.reduce((sum, item) => sum + item.amount, 0),
  })

  for (const item of normalizedItems) {
    await Product.findByIdAndUpdate(item.productId, { $inc: { sold: item.quantity } })
  }

  res.status(201).json({ bill })
})

billingRouter.delete('/bills/:id', requireAuth, async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    const index = memoryBills.findIndex((bill) => bill._id === req.params.id)
    if (index === -1) return res.status(404).json({ message: 'Bill not found' })
    memoryBills.splice(index, 1)
    return res.json({ message: 'Bill completed and deleted' })
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: 'Bill not found' })
  }

  const bill = await Bill.findByIdAndDelete(req.params.id)
  if (!bill) return res.status(404).json({ message: 'Bill not found' })
  res.json({ message: 'Bill completed and deleted' })
})
