import { useEffect, useState } from 'react'
import 'bootstrap/dist/css/bootstrap.min.css'
import QRCode from 'qrcode'

const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/$/, '')

function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [newProduct, setNewProduct] = useState({ name: '', unit: '250 gm', price: '' })
  const [editingProduct, setEditingProduct] = useState(null)
  const [stockModal, setStockModal] = useState(null)
  const [stockQuantity, setStockQuantity] = useState('')
  const [activeView, setActiveView] = useState('stock')
  const [customerName, setCustomerName] = useState('')
  const [billItems, setBillItems] = useState([{ productId: '', quantity: '1', price: '' }])
  const [bills, setBills] = useState([])
  const [upiQr, setUpiQr] = useState('')
  const [qrImage, setQrImage] = useState('')
  const [installPrompt, setInstallPrompt] = useState(null)
  const [isInstalled, setIsInstalled] = useState(false)

  useEffect(() => {
    fetch(`${API_URL}/api/auth/me`, { credentials: 'include' })
      .then((response) => response.ok ? response.json() : { user: null })
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    if (user) {
      loadProducts()
      loadBills()
    }
  }, [user])

  async function loadProducts() {
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/api/inventory/products`, { credentials: 'include' })
      const data = await response.json()

      if (!response.ok) throw new Error(data.message || 'Failed to fetch products')
      setProducts(data.products || [])
    } catch (error) {
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadBills() {
    const response = await fetch(`${API_URL}/api/billing/bills`, { credentials: 'include' })
    if (response.ok) {
      const data = await response.json()
      setBills(data.bills || [])
    }
  }

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      })
      const data = await response.json().catch(() => null)

      if (!response.ok) throw new Error(data?.message || `Server error (${response.status})`)
      setUser(data.user)
      setPassword('')
      loadProducts() // Load products immediately after a successful admin session
    } catch (loginError) {
      setError(loginError.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleLogout() {
    await fetch(`${API_URL}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    })
    setUser(null)
  }

  async function addProduct(event) {
    event.preventDefault()
    const response = await fetch(`${API_URL}/api/inventory/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ...newProduct, price: Number(newProduct.price) }),
    })
    if (response.ok) {
      setNewProduct({ name: '', unit: '250 gm', price: '' })
      setShowForm(false)
      loadProducts()
    }
  }

  async function updateStock(id, type) {
    const product = products.find((item) => item._id === id)
    setStockQuantity('')
    setStockModal({ id, type, name: product?.name || 'Product' })
  }

  async function submitStockUpdate(event) {
    event.preventDefault()
    const quantity = Number(stockQuantity)
    if (!stockModal || !Number.isFinite(quantity) || quantity <= 0) {
      setError('Enter a valid stock quantity')
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/api/inventory/products/${stockModal.id}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ type: stockModal.type, quantity }),
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        setError(data?.message || 'Unable to update stock')
        return
      }

      setStockModal(null)
      setStockQuantity('')
      setError('')
      await loadProducts()
    } catch (stockError) {
      setError(stockError.message || 'Unable to update stock')
    } finally {
      setLoading(false)
    }
  }

  async function saveProductEdit(event) {
    event.preventDefault()
    const response = await fetch(`${API_URL}/api/inventory/products/${editingProduct._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: editingProduct.name,
        unit: editingProduct.unit,
        price: Number(editingProduct.price),
      }),
    })

    if (!response.ok) {
      const data = await response.json()
      setError(data.message || 'Unable to update product')
      return
    }
    setEditingProduct(null)
    setError('')
    loadProducts()
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}"?`)) return

    const response = await fetch(`${API_URL}/api/inventory/products/${product._id}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    if (!response.ok) {
      const data = await response.json()
      setError(data.message || 'Unable to delete product')
      return
    }
    setError('')
    loadProducts()
  }

  function updateBillItem(index, field, value) {
    setBillItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item
      if (field === 'productId') {
        const product = products.find((entry) => entry._id === value)
        return { ...item, productId: value, price: product ? String(product.price) : '' }
      }
      return { ...item, [field]: value }
    }))
  }

  function addBillItem() {
    setBillItems((current) => [...current, { productId: '', quantity: '1', price: '' }])
  }

  function removeBillItem(index) {
    setBillItems((current) => current.length === 1 ? current : current.filter((_, itemIndex) => itemIndex !== index))
  }

  const billTotal = billItems.reduce((sum, item) => {
    return sum + (Number(item.quantity) || 0) * (Number(item.price) || 0)
  }, 0)

  async function createBill(event) {
    event.preventEvent?.()
    event.preventDefault()
    if (!customerName.trim()) {
      window.alert('Please enter the customer name')
      return
    }

    const response = await fetch(`${API_URL}/api/billing/bills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        customerName: customerName.trim(),
        items: billItems.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          price: Number(item.price),
        })),
      }),
    })

    const data = await response.json()
    if (!response.ok) {
      window.alert(data.message || 'Unable to create bill')
      return
    }

    setCustomerName('')
    setBillItems([{ productId: '', quantity: '1', price: '' }])
    await Promise.all([loadBills(), loadProducts()])
  }

  async function completeBill(bill) {
    if (!window.confirm(`Mark bill ${bill.billNumber} as done and delete it?`)) return

    const response = await fetch(`${API_URL}/api/billing/bills/${bill._id}`, {
      method: 'DELETE',
      credentials: 'include',
    })

    if (!response.ok) {
      const data = await response.json()
      window.alert(data.message || 'Unable to complete bill')
      return
    }
    loadBills()
  }

  useEffect(() => {
    const amount = billTotal > 0 ? `&am=${billTotal.toFixed(2)}` : ''
    const upiUrl = `upi://pay?pa=priyanshidave1@oksbi&pn=Priyanshi%20Dave${amount}&cu=INR`

    QRCode.toDataURL(upiUrl, { width: 260, margin: 2, color: { dark: '#000000', light: '#ffffff' } })
      .then(setUpiQr)
      .catch(() => setUpiQr(''))
  }, [billTotal])

  useEffect(() => {
    const originalTitle = document.title

    const clearPrintTitle = () => {
      document.title = ''
    }

    const restoreTitle = () => {
      document.title = originalTitle
    }

    window.addEventListener('beforeprint', clearPrintTitle)
    window.addEventListener('afterprint', restoreTitle)

    return () => {
      window.removeEventListener('beforeprint', clearPrintTitle)
      window.removeEventListener('afterprint', restoreTitle)
      document.title = originalTitle
    }
  }, [])

  useEffect(() => {
    const handleInstallPrompt = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }

    const handleAppInstalled = () => {
      setInstallPrompt(null)
      setIsInstalled(true)
    }

    const standaloneMode = window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true

    setIsInstalled(standaloneMode)
    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  async function installApp() {
    if (!installPrompt) return

    await installPrompt.prompt()
    const choice = await installPrompt.userChoice

    if (choice.outcome === 'accepted') {
      setInstallPrompt(null)
      setIsInstalled(true)
    }
  }

  if (checking) {
    return <main className="loading-screen"><div className="spinner" /></main>
  }

  if (!user) {
    return (
      <main className="page">
        <section className="login-card">
          <div className="brand-mark" aria-hidden="true">ॐ</div>
          <div className="heading">
            <p className="eyebrow">Admin portal</p>
            <h1>Welcome back</h1>
            <p>Sign in to manage your account.</p>
          </div>

          <form onSubmit={handleLogin}>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              required
            />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />

            {error && <div className="error" role="alert">{error}</div>}

            <button className="signin-button" type="submit" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main className="dashboard">
      <nav>
        <div className="nav-brand">
          <span className="nav-logo">ॐ</span>
          <div className="brand-text">
            <strong>BHOLENATH</strong>
            <small>FARSAN &amp; NAMKEEN</small>
          </div>
        </div>
        <div className="nav-actions">
          <button className={activeView === 'stock' ? 'nav-view active' : 'nav-view'} onClick={() => setActiveView('stock')}>Stock</button>
          <button className={activeView === 'billing' ? 'nav-view active' : 'nav-view'} onClick={() => setActiveView('billing')}>Billing</button>
          <button className="logout-button" onClick={handleLogout}>
            <span aria-hidden="true">↪</span> Logout
          </button>
          {(installPrompt || isInstalled) && (
            <button
              type="button"
              className="pwa-install-button"
              onClick={installApp}
              disabled={isInstalled}
            >
              <span aria-hidden="true">↓</span>
              {isInstalled ? 'Installed' : 'Install App'}
            </button>
          )}
        </div>
      </nav>

      {stockModal && (
        <div className="stock-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setStockModal(null)
        }}>
          <form className="stock-modal" onSubmit={submitStockUpdate} role="dialog" aria-modal="true" aria-labelledby="stock-modal-title">
            <div className="modal-header">
              <div>
                <p className="stock-modal-label">Add stock</p>
                <h2 id="stock-modal-title">{stockModal.name}</h2>
              </div>
              <button type="button" className="stock-modal-close" aria-label="Close" onClick={() => setStockModal(null)}>×</button>
            </div>

            <div className="modal-body">
              <label htmlFor="stock-quantity">Quantity</label>
              <input
                id="stock-quantity"
                type="number"
                min="0.01"
                step="0.01"
                value={stockQuantity}
                onChange={(event) => setStockQuantity(event.target.value)}
                placeholder="Enter quantity"
                autoFocus
                required
              />
              {error && <div className="error" role="alert">{error}</div>}
            </div>

            <div className="modal-footer">
              <button type="button" className="secondary-action" onClick={() => setStockModal(null)}>Cancel</button>
              <button type="submit" disabled={loading}>{loading ? 'Adding...' : 'Add Stock'}</button>
            </div>
          </form>
        </div>
      )}

      <section className="dashboard-content">
        <p className="eyebrow">Admin dashboard</p>
        <h1>Welcome, {user.username}</h1>
        <div className="stock-summary stock-summary-three">
          <div><span>Total products</span><strong>{products.length}</strong></div>
          <div><span>Stock added</span><strong>{products.reduce((sum, item) => sum + Number(item.added || 0), 0)}</strong></div>
          <div><span>Remaining stock</span><strong>{products.reduce((sum, item) => sum + Number(item.opening || 0) + Number(item.added || 0) - Number(item.sold || 0), 0)}</strong></div>
        </div>

        {activeView === 'stock' && (
          <div className="product-section">
            <div className="product-section-header">
              <h2>Products</h2>
              <button className="add-product-button" onClick={() => setShowForm((prev) => !prev)}>
                {showForm ? 'Cancel' : 'Add Product'}
              </button>
            </div>

            {showForm && (
              <form className="product-form" onSubmit={addProduct}>
                <div className="form-group">
                  <label htmlFor="product-name">Product Name</label>
                  <input
                    id="product-name"
                    value={newProduct.name}
                    onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="product-unit">Unit</label>
                  <input
                    id="product-unit"
                    value={newProduct.unit}
                    onChange={(e) => setNewProduct({ ...newProduct, unit: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="product-price">Price</label>
                  <input
                    id="product-price"
                    type="number"
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                    required
                  />
                </div>

                {error && <div className="error" role="alert">{error}</div>}

                <button type="submit" disabled={loading}>
                  {loading ? 'Adding product...' : 'Add Product'}
                </button>
              </form>
            )}

            {loading ? (
              <div className="loading-spinner" />
            ) : (
              <div className="product-list">
                {products.length === 0 ? (
                  <p>No products found. Add a new product.</p>
                ) : (
                  products.map((product) => {
                    const remaining = Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
                    return (
                      <div className="product-card" key={product._id}>
                        {editingProduct?._id === product._id ? (
                          <form className="edit-product-form" onSubmit={saveProductEdit}>
                            <div className="edit-product-title">
                              <span>Edit Product</span>
                              <strong>{editingProduct.name}</strong>
                            </div>
                            <div className="edit-product-fields">
                              <input value={editingProduct.name} onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })} required />
                              <input value={editingProduct.unit} onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })} required />
                              <input type="number" value={editingProduct.price} onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })} required />
                              <button type="submit">Save</button>
                              <button type="button" className="secondary-action" onClick={() => setEditingProduct(null)}>Cancel</button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="product-info">
                              <h3>{product.name}</h3>
                              <div className="stock-details">
                                <span>Unit: <strong>{product.unit}</strong></span>
                                <span>Price: <strong>₹{product.price}</strong></span>
                                <span>Added: <strong>{product.added || 0}</strong></span>
                                <span className={remaining <= 0 ? 'low-stock' : ''}>Remaining: <strong>{remaining}</strong></span>
                              </div>
                            </div>
                            <div className="stock-actions">
                              <button onClick={() => updateStock(product._id, 'add')}>Add Stock</button>
                              <button className="secondary-action" onClick={() => setEditingProduct({ ...product })}>Edit</button>
                              <button className="delete-action" onClick={() => deleteProduct(product)}>Delete</button>
                            </div>
                          </>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>
        )}

        {activeView === 'billing' && (
          <div className="billing-layout">
            <section className="bill-form-card">
              <div className="bill-header">
                <div>
                  <p className="eyebrow mb-1">New invoice</p>
                  <h2>Create Bill</h2>
                </div>
                <button type="button" className="print-button" onClick={() => window.print()}>Print</button>
              </div>

              <form onSubmit={createBill}>
                <div className="customer-row">
                  <label htmlFor="customer-name">Customer name</label>
                  <input id="customer-name" value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Enter customer name" required />
                  <div className="bill-date"><span>Date</span><strong>{new Date().toLocaleDateString('en-IN')}</strong></div>
                </div>

                <div className="bill-table-wrap">
                  <table className="bill-table">
                    <thead><tr><th>Item</th><th>Quantity</th><th>Rate</th><th>Amount</th><th /></tr></thead>
                    <tbody>
                      {billItems.map((item, index) => (
                        <tr key={index}>
                          <td>
                            <select value={item.productId} onChange={(event) => updateBillItem(index, 'productId', event.target.value)} required>
                              <option value="">Select item</option>
                              {products.map((product) => {
                                const remaining = Number(product.opening || 0) + Number(product.added || 0) - Number(product.sold || 0)
                                return (
                                  <option key={product._id} value={product._id}>
                                    {product.name} — {product.unit} (Qty: {remaining})
                                  </option>
                                )
                              })}
                            </select>
                          </td>
                          <td><input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => updateBillItem(index, 'quantity', event.target.value)} required /></td>
                          <td><input type="number" min="0" step="0.01" value={item.price} onChange={(event) => updateBillItem(index, 'price', event.target.value)} required /></td>
                          <td className="bill-amount">₹{((Number(item.quantity) || 0) * (Number(item.price) || 0)).toFixed(2)}</td>
                          <td><button type="button" className="bill-remove" onClick={() => removeBillItem(index)} disabled={billItems.length === 1}>×</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button type="button" className="add-item-button" onClick={addBillItem}>+ Add Item</button>
                <div className="bill-total-row"><span>Total</span><strong>₹{billTotal.toFixed(2)}</strong></div>
                <div className="upi-payment-box">
                  {upiQr && <img src={upiQr} alt="Priyanshi Dave UPI QR code" />}
                  <div>
                    <strong>Priyanshi Dave</strong>
                    <span>UPI: priyanshidave1@oksbi</span>
                    <small>Scan to pay with any UPI app</small>
                  </div>
                </div>
                <button type="submit" className="save-bill-button">Save Bill</button>
              </form>
            </section>

            <section className="bill-history-card">
              <h2>Recent Bills</h2>
              {bills.length === 0 ? <p className="empty-bills">No bills created yet.</p> : (
                <div className="bill-history-list">
                  {bills.map((bill) => (
                    <div className="bill-history-item" key={bill._id}>
                      <div><strong>{bill.billNumber}</strong><span>{bill.customerName}</span></div>
                      <div className="bill-history-actions">
                        <strong>₹{Number(bill.total).toFixed(2)}</strong>
                        <button type="button" className="bill-done-button" onClick={() => completeBill(bill)}>Done</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        <div className="print-receipt">
          <div className="print-brand"><strong>BHOLENATH</strong><span>FARSAN & NAMKEEN</span></div>
          <div className="print-meta">
            <div><span>Customer</span><strong>{customerName || 'Walk-in Customer'}</strong></div>
            <div><span>Date</span><strong>{new Date().toLocaleDateString('en-IN')}</strong></div>
          </div>
          <table>
            <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
            <tbody>
              {billItems.map((item, index) => {
                const product = products.find((entry) => entry._id === item.productId)
                return (
                  <tr key={index}>
                    <td>{product?.name || '-'}</td>
                    <td>{item.quantity}</td>
                    <td>₹{Number(item.price || 0).toFixed(2)}</td>
                    <td>₹{((Number(item.quantity) || 0) * (Number(item.price) || 0)).toFixed(2)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="print-total"><span>Total</span><strong>₹{billTotal.toFixed(2)}</strong></div>
          {upiQr && (
            <div className="print-payment">
              <img src={upiQr} alt="UPI payment QR" />
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default App
