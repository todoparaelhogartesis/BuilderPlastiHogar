import React, { useState, useEffect } from 'react';
import { Upload, Plus, Search, Image as ImageIcon, Save, Trash2, X, ShoppingBag, Edit2, RefreshCw, Zap } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase';

const ProductsManager = ({ onBack }) => {
  const R2_URL = import.meta.env.VITE_R2_PUBLIC_URL || '';
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [editingProduct, setEditingProduct] = useState(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    if (!supabase) {
      console.warn('Supabase is not configured.');
      setLoading(false);
      return;
    }
    
    setLoading(true);
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching products:', error);
      showMessage('Error al cargar productos', 'error');
    } else {
      setProducts(data || []);
    }
    setLoading(false);
  };

  const showMessage = (text, type) => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: '', type: '' }), 5000);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        const productsToUpsert = data.map(row => ({
          sku: String(row['CLAVE'] || ''),
          name: row['DESCRIPCION'] || 'Sin nombre',
          price: parseFloat(row['PRECIO 1']) || 0,
          stock: parseFloat(row['EXIST.']) || 0,
          category: row['CATEGORIA'] || 'General'
        })).filter(p => p.sku);

        if (productsToUpsert.length === 0) {
          showMessage('No se encontraron productos válidos en el archivo', 'error');
          setUploading(false);
          return;
        }

        if (!supabase) {
          showMessage('Supabase no está configurado', 'error');
          setUploading(false);
          return;
        }

        const { error } = await supabase
          .from('products')
          .upsert(productsToUpsert, { onConflict: 'sku' });

        if (error) throw error;

        showMessage(`Se procesaron ${productsToUpsert.length} productos correctamente`, 'success');
        fetchProducts();
      } catch (error) {
        console.error('Error importing products:', error);
        showMessage(`Error: ${error.message || 'Error al importar el archivo XLS'}`, 'error');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  const updateImageUrl = async (id, url) => {
    if (!supabase) {
      showMessage('Supabase no está configurado', 'error');
      return;
    }

    const { error } = await supabase
      .from('products')
      .update({ image_url: url })
      .eq('id', id);

    if (error) {
      showMessage('Error al actualizar la imagen', 'error');
    } else {
      setProducts(products.map(p => p.id === id ? { ...p, image_url: url } : p));
      showMessage('Imagen actualizada', 'success');
    }
  };

  const handleUpdateProduct = async (e) => {
    e.preventDefault();
    if (!supabase || !editingProduct) return;

    const { error } = await supabase
      .from('products')
      .update({
        name: editingProduct.name,
        price: parseFloat(editingProduct.price),
        stock: parseFloat(editingProduct.stock),
        category: editingProduct.category,
        image_url: editingProduct.image_url,
        sku: editingProduct.sku
      })
      .eq('id', editingProduct.id);

    if (error) {
      showMessage(`Error al actualizar: ${error.message}`, 'error');
    } else {
      showMessage('Producto actualizado correctamente', 'success');
      setEditingProduct(null);
      fetchProducts();
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar este producto?')) return;
    if (!supabase) return;

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);

    if (error) {
      showMessage('Error al eliminar el producto', 'error');
    } else {
      showMessage('Producto eliminado', 'success');
      fetchProducts();
    }
  };

  const handleSyncR2 = async () => {
    if (!supabase || !R2_URL) {
      showMessage('Configuración incompleta para sincronizar', 'error');
      return;
    }

    const productsToSync = products.filter(p => !p.image_url);
    if (productsToSync.length === 0) {
      showMessage('No hay productos pendientes de sincronizar', 'success');
      return;
    }

    setLoading(true);
    let successCount = 0;

    for (const product of productsToSync) {
      const r2Url = `${R2_URL}/${encodeURIComponent(product.name)}.jpg`;
      const { error } = await supabase
        .from('products')
        .update({ image_url: r2Url })
        .eq('id', product.id);
      
      if (!error) successCount++;
    }

    showMessage(`Sincronizados ${successCount} productos con R2`, 'success');
    fetchProducts();
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.sku.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="manager-container">
      <div className="manager-header">
        <div className="header-left">
          <button className="btn-back" onClick={onBack}>
            <X size={20} />
          </button>
          <h2>Gestión de Productos</h2>
        </div>
        
        <div className="header-actions">
          <button className="btn-refresh" onClick={fetchProducts} title="Actualizar lista">
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </button>

          <button className="btn-sync" onClick={handleSyncR2} title="Sincronizar enlaces R2">
            <Zap size={18} />
          </button>

          <label className="btn-upload">
            <Upload size={18} />
            {uploading ? 'Subiendo...' : 'Importar XLS'}
            <input 
              type="file" 
              accept=".xls,.xlsx" 
              onChange={handleFileUpload} 
              hidden 
              disabled={uploading}
            />
          </label>

          <div className="search-bar">
            <Search size={18} />
            <input 
              type="text" 
              placeholder="Buscar por nombre o SKU..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {message.text && (
        <div className={`status-message ${message.type}`}>
          {message.text}
        </div>
      )}

      {!supabase && (
        <div className="status-message error">
          <strong>Configuración faltante:</strong> No se han detectado las variables de entorno de Supabase. 
          Por favor, configura <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>.
        </div>
      )}

      {loading ? (
        <div className="loading-state">Cargando inventario...</div>
      ) : (
        <div className="products-grid">
          {filteredProducts.map((product) => (
            <div key={product.id} className="product-card">
              <div className="product-image">
                <button 
                  className="btn-edit-overlay" 
                  onClick={() => setEditingProduct(product)}
                  title="Editar producto"
                >
                  <Edit2 size={20} />
                </button>
                {product.image_url || R2_URL ? (
                  <img 
                    src={product.image_url || `${R2_URL}/${encodeURIComponent(product.name)}.jpg`} 
                    alt={product.name} 
                    onError={(e) => {
                      if (product.image_url) {
                        e.target.src = `https://placehold.co/400x300/003366/ffffff?text=${encodeURIComponent(product.name)}`;
                      } else {
                        // Fallback final si falla todo
                        e.target.parentElement.innerHTML = `
                          <div class="image-placeholder">
                            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
                            <span>Sin imagen en R2</span>
                          </div>
                        `;
                      }
                    }}
                  />
                ) : (
                  <div className="image-placeholder">
                    <ImageIcon size={40} />
                    <span>Sin imagen</span>
                  </div>
                )}
              </div>
              
              <div className="product-info">
                <span className="product-sku">{product.sku}</span>
                <h3 className="product-name">{product.name}</h3>
                <p className="product-category">{product.category}</p>
                
                <div className="product-stats">
                  <div className="stat">
                    <span className="label">Precio</span>
                    <span className="value">${product.price.toLocaleString()}</span>
                  </div>
                  <div className="stat">
                    <span className="label">Stock</span>
                    <span className={`value ${product.stock <= 0 ? 'out-of-stock' : ''}`}>
                      {product.stock}
                    </span>
                  </div>
                </div>

                <div className="card-footer-actions">
                   <button className="btn-edit-main" onClick={() => setEditingProduct(product)}>
                     <Edit2 size={16} /> Editar Datos
                   </button>
                </div>
              </div>
            </div>
          ))}
          
          {filteredProducts.length === 0 && (
            <div className="empty-state">
              <ShoppingBag size={48} />
              <p>No se encontraron productos.</p>
              <span>Sube un archivo XLS para comenzar.</span>
            </div>
          )}
        </div>
      )}

      {/* Modal de Edición */}
      {editingProduct && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Editar Producto</h3>
              <button className="btn-close-modal" onClick={() => setEditingProduct(null)}>
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={handleUpdateProduct} className="edit-form">
              <div className="form-group">
                <label>Nombre del Producto</label>
                <input 
                  type="text" 
                  value={editingProduct.name} 
                  onChange={(e) => setEditingProduct({...editingProduct, name: e.target.value})}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>SKU / Clave</label>
                  <input 
                    type="text" 
                    value={editingProduct.sku} 
                    onChange={(e) => setEditingProduct({...editingProduct, sku: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Categoría</label>
                  <input 
                    type="text" 
                    value={editingProduct.category} 
                    onChange={(e) => setEditingProduct({...editingProduct, category: e.target.value})}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Precio</label>
                  <input 
                    type="number" 
                    step="0.01"
                    value={editingProduct.price} 
                    onChange={(e) => setEditingProduct({...editingProduct, price: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Stock</label>
                  <input 
                    type="number" 
                    value={editingProduct.stock} 
                    onChange={(e) => setEditingProduct({...editingProduct, stock: e.target.value})}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>URL de Imagen</label>
                <input 
                  type="text" 
                  value={editingProduct.image_url || ''} 
                  onChange={(e) => setEditingProduct({...editingProduct, image_url: e.target.value})}
                  placeholder="https://ejemplo.com/imagen.jpg"
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-delete" onClick={() => handleDeleteProduct(editingProduct.id)}>
                  <Trash2 size={18} /> Eliminar
                </button>
                <div className="right-actions">
                  <button type="button" className="btn-cancel" onClick={() => setEditingProduct(null)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn-save-full">
                    <Save size={18} /> Guardar Cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductsManager;
