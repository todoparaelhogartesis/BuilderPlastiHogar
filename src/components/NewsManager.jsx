import React, { useState, useEffect, useRef, memo } from 'react';
import { X, Save, Trash2, Plus, Bold, Italic, Underline, Type, Image, Upload, FileText, ChevronRight, ChevronDown, Copy, RefreshCw, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// BLOQUE DE TEXTO
const TextBlock = memo(({ block, onUpdate, onRemove }) => {
  const editorRef = useRef(null);
  const isInitialized = useRef(false);
  const [activeStyles, setActiveStyles] = useState({ bold: false, italic: false, underline: false });
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [currentSize, setCurrentSize] = useState('Normal');
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setShowSizeMenu(false);
    };
    if (showSizeMenu) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSizeMenu]);

  useEffect(() => {
    if (editorRef.current && !isInitialized.current) {
      editorRef.current.innerHTML = block.content || '';
      isInitialized.current = true;
    }
  }, [block.id]);

  const checkStyles = () => {
    setActiveStyles({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline')
    });
  };

  const execCommand = (command, value = null) => {
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand(command, false, value);
      checkStyles();
      setShowSizeMenu(false);
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const text = (e.originalEvent || e).clipboardData.getData('text/plain');
    const formattedText = text.replace(/\n/g, '<br>');
    document.execCommand('insertHTML', false, formattedText);
    onUpdate(editorRef.current.innerHTML);
  };

  const fontSizes = [
    { label: 'Pequeño', value: '1' },
    { label: 'Normal', value: '3' },
    { label: 'Grande', value: '5' },
    { label: 'Título', value: '7' }
  ];

  return (
    <div className="content-block text-block">
      <div className="block-actions">
        <button onClick={onRemove} className="btn-remove"><Trash2 size={16} /></button>
      </div>
      <div className="text-block-wrapper">
        <div className="block-toolbar">
          <button className={activeStyles.bold ? 'active' : ''} onMouseDown={(e) => { e.preventDefault(); execCommand('bold'); }}><Bold size={16} /></button>
          <button className={activeStyles.italic ? 'active' : ''} onMouseDown={(e) => { e.preventDefault(); execCommand('italic'); }}><Italic size={16} /></button>
          <button className={activeStyles.underline ? 'active' : ''} onMouseDown={(e) => { e.preventDefault(); execCommand('underline'); }}><Underline size={16} /></button>
          <div className="premium-size-selector" ref={menuRef}>
            <button className="size-trigger" onMouseDown={(e) => { e.preventDefault(); setShowSizeMenu(!showSizeMenu); }}><Type size={16} /><span>{currentSize}</span><ChevronDown size={14} className={showSizeMenu ? 'rotated' : ''} /></button>
            {showSizeMenu && (
              <div className="size-menu" onMouseDown={(e) => e.preventDefault()}>
                {fontSizes.map((size) => (
                  <div key={size.value} className="size-option" onClick={() => { setCurrentSize(size.label); execCommand('fontSize', size.value); }}>{size.label}</div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="editable-area" contentEditable ref={editorRef} onKeyUp={checkStyles} onMouseUp={checkStyles} onPaste={handlePaste} onBlur={() => onUpdate(editorRef.current.innerHTML)} suppressContentEditableWarning={true}></div>
      </div>
    </div>
  );
});

const NewsManager = ({ onBack }) => {
  const [newsList, setNewsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentNews, setCurrentNews] = useState({ title: '', subtitle: '', header_image: '', blocks: [] });
  const [message, setMessage] = useState({ text: '', type: '' });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [r2Link, setR2Link] = useState('');
  const [newsToDelete, setNewsToDelete] = useState(null);

  useEffect(() => { fetchNews(); }, []);

  const fetchNews = async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.from('news').select('*').order('created_at', { ascending: false });
    if (error) showMessage('Error al cargar noticias', 'error');
    else {
      const parsedData = data?.map(item => ({
        ...item,
        blocks: typeof item.content === 'string' && item.content.startsWith('[') 
          ? JSON.parse(item.content) 
          : [{ id: Date.now(), type: 'text', content: item.content || '' }]
      }));
      setNewsList(parsedData || []);
    }
    setLoading(false);
  };

  const showMessage = (text, type) => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: '', type: '' }), 5000);
  };

  const addBlock = (type) => {
    setCurrentNews(prev => ({ ...prev, blocks: [...prev.blocks, { id: Date.now(), type, content: '' }] }));
  };

  const updateBlock = (id, content) => {
    setCurrentNews(prev => ({ ...prev, blocks: prev.blocks.map(b => b.id === id ? { ...b, content } : b) }));
  };

  const removeBlock = (id) => {
    setCurrentNews(prev => ({ ...prev, blocks: prev.blocks.filter(b => b.id !== id) }));
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showMessage('Enlace copiado al portapapeles', 'success');
  };

  const handleSave = async () => {
    if (!supabase) return;
    if (!currentNews.title) { showMessage('El título es obligatorio', 'error'); return; }
    const newsData = { title: currentNews.title, subtitle: currentNews.subtitle, header_image: currentNews.header_image, content: JSON.stringify(currentNews.blocks) };
    const { error } = currentNews.id ? await supabase.from('news').update(newsData).eq('id', currentNews.id) : await supabase.from('news').insert([newsData]);
    if (error) showMessage(`Error: ${error.message}`, 'error');
    else { showMessage('Noticia guardada correctamente', 'success'); setCurrentNews({ title: '', subtitle: '', header_image: '', blocks: [] }); fetchNews(); }
  };

  const confirmDelete = async () => {
    if (!newsToDelete) return;
    const { error } = await supabase.from('news').delete().eq('id', newsToDelete.id);
    if (error) showMessage(`Error: ${error.message}`, 'error');
    else {
      showMessage('Artículo eliminado', 'success');
      if (currentNews.id === newsToDelete.id) {
        setCurrentNews({ title: '', subtitle: '', header_image: '', blocks: [] });
      }
      setNewsToDelete(null);
      fetchNews();
    }
  };

  const handleR2Upload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const accessKeyId = import.meta.env.VITE_R2_ACCESS_KEY_ID;
    const secretAccessKey = import.meta.env.VITE_R2_SECRET_ACCESS_KEY;
    const bucketName = import.meta.env.VITE_R2_BUCKET_NAME;
    const accountId = import.meta.env.VITE_CLOUDFLARE_ACCOUNT_ID;
    const r2Url = import.meta.env.VITE_R2_PUBLIC_URL;
    if (!accessKeyId || !secretAccessKey || !bucketName || !accountId) { showMessage('Faltan credenciales', 'error'); return; }
    setUploadingImage(true);
    try {
      const s3Client = new S3Client({ region: "auto", endpoint: `https://${accountId}.r2.cloudflarestorage.com`, credentials: { accessKeyId, secretAccessKey } });
      const fileName = `news/${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
      const arrayBuffer = await file.arrayBuffer();
      const body = new Uint8Array(arrayBuffer);
      await s3Client.send(new PutObjectCommand({ Bucket: bucketName, Key: fileName, Body: body, ContentType: file.type }));
      setR2Link(`${r2Url}/${fileName}`);
      showMessage('¡Imagen en la nube!', 'success');
    } catch (error) { showMessage(`Falla R2: ${error.message}`, 'error'); } finally { setUploadingImage(false); }
  };

  return (
    <div className="full-manager news-manager-pro">
      <style>{`
        .modal-emergency-overlay {
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          background: rgba(0, 8, 16, 0.95) !important;
          backdrop-filter: blur(12px) !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          z-index: 9999999 !important;
        }
        .modal-emergency-box {
          background: #001a35 !important;
          border: 2px solid #ffcc00 !important;
          padding: 40px !important;
          border-radius: 30px !important;
          width: 90% !important;
          max-width: 480px !important;
          text-align: center !important;
          box-shadow: 0 0 80px rgba(255, 204, 0, 0.2) !important;
          color: white !important;
        }
        .modal-emergency-box h3 { font-size: 2rem !important; font-weight: 900 !important; margin-bottom: 15px !important; }
        .modal-emergency-box p { color: #a0aec0 !important; margin-bottom: 30px !important; font-size: 1.1rem !important; }
        .modal-emergency-btns { display: flex !important; gap: 15px !important; justify-content: center !important; }
        .btn-modal-cancel { background: #1a202c !important; color: white !important; padding: 15px 30px !important; border-radius: 15px !important; font-weight: 700 !important; border: 1px solid #2d3748 !important; cursor: pointer !important; }
        .btn-modal-delete { background: #e53e3e !important; color: white !important; padding: 15px 30px !important; border-radius: 15px !important; font-weight: 900 !important; border: none !important; cursor: pointer !important; }
        .btn-modal-delete:hover { transform: scale(1.05) !important; background: #c53030 !important; }

        .btn-card-delete {
          position: absolute;
          bottom: 10px;
          right: 10px;
          background: rgba(229, 62, 62, 0.1);
          color: #e53e3e;
          border: 1px solid rgba(229, 62, 62, 0.2);
          width: 32px;
          height: 32px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s;
          opacity: 0.6;
        }
        .btn-card-delete:hover {
          background: #e53e3e;
          color: white;
          opacity: 1;
          transform: scale(1.1);
        }
        .news-card-mini { position: relative; }
      `}</style>

      <aside className="news-sidebar-pro">
        <div className="sidebar-top">
          <button className="btn-icon-yellow" onClick={onBack} title="Volver"><X size={20} /></button>
          <h2>Noticias</h2>
          <button className="btn-icon-yellow" onClick={() => { setCurrentNews({ title: '', subtitle: '', header_image: '', blocks: [] }); setR2Link(''); }} title="Nueva Noticia"><Plus size={20} /></button>
        </div>
        <div className="sidebar-list">
          {newsList.map(item => (
            <div key={item.id} className={`news-card-mini ${currentNews.id === item.id ? 'active' : ''}`} onClick={() => setCurrentNews(item)}>
              <div className="mini-img">{item.header_image ? <img src={item.header_image} /> : <Image size={20} />}</div>
              <div className="mini-info"><h4>{item.title}</h4><span>{new Date(item.created_at).toLocaleDateString()}</span></div>
              
              {/* Botón de Borrado Directo */}
              <button 
                className="btn-card-delete" 
                onClick={(e) => {
                  e.stopPropagation(); // Evitar que se seleccione la noticia al darle a borrar
                  setNewsToDelete(item);
                }}
                title="Eliminar esta noticia"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {newsList.length === 0 && <div className="empty-state-mini">No hay noticias creadas.</div>}
        </div>
      </aside>

      <main className="editor-workspace">
        <header className="workspace-header">
          <div className="header-content">
            <div className="header-left-side"><span className="badge">{currentNews.id ? 'Editando Artículo' : 'Nuevo Artículo'}</span></div>
            <div className="header-center-side">
              <textarea className="main-title-input" placeholder="Escribe un título impactante..." rows="1" value={currentNews.title} onChange={e => { setCurrentNews({...currentNews, title: e.target.value}); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }} />
            </div>
            <div className="header-right-side">
              <div className="r2-quick-upload">
                {r2Link ? (
                  <div className="r2-link-box-pro">
                    <input type="text" value={r2Link} readOnly onClick={e => e.target.select()} />
                    <button className="btn-copy" onClick={() => copyToClipboard(r2Link)} title="Copiar"><Copy size={16} /></button>
                    <button className="btn-reset" onClick={() => setR2Link('')} title="Subir otra"><RefreshCw size={16} /></button>
                  </div>
                ) : (
                  <label className="btn-r2-pro"><Upload size={18} /> {uploadingImage ? 'Subiendo...' : 'Subir Imagen a R2'}<input type="file" onChange={handleR2Upload} hidden disabled={uploadingImage} /></label>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="editor-scroll-area">
          <div className="editor-content-blocks">
            <div className="header-fields">
              <textarea className="subtitle-input" placeholder="Subtítulo o descripción breve..." value={currentNews.subtitle} onChange={e => setCurrentNews({...currentNews, subtitle: e.target.value})} />
              <div className="image-url-field"><Image size={20} /><input type="text" placeholder="URL de la imagen de portada..." value={currentNews.header_image} onChange={e => setCurrentNews({...currentNews, header_image: e.target.value})} /></div>
              {currentNews.header_image && <div className="header-preview"><img src={currentNews.header_image} alt="Preview" /></div>}
            </div>
            <div className="blocks-container">
              {currentNews.blocks.map((block) => {
                if (block.type === 'text') return <TextBlock key={block.id} block={block} onUpdate={(content) => updateBlock(block.id, content)} onRemove={() => removeBlock(block.id)} />;
                return (
                  <div key={block.id} className="content-block image-block">
                    <div className="block-actions"><button onClick={() => removeBlock(block.id)} className="btn-remove"><Trash2 size={16} /></button></div>
                    <div className="image-block-wrapper">
                      <div className="image-input-group"><Image size={20} /><input type="text" placeholder="URL de la imagen..." value={block.content} onChange={(e) => updateBlock(block.id, e.target.value)} /></div>
                      {block.content && <img src={block.content} className="block-image-preview" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="workspace-footer">
          <div className="footer-content">
            <div className="footer-left">
              {/* Espacio reservado para equilibrio visual */}
            </div>
            <div className="footer-center">
              <button className="btn-add-block-pro" onClick={() => addBlock('text')}><Type size={18} /> Agregar Párrafo</button>
              <button className="btn-add-block-pro" onClick={() => addBlock('image')}><Image size={18} /> Agregar Imagen</button>
            </div>
            <div className="footer-right">
              <button className="btn-save-pro" onClick={handleSave}><Save size={20} /> Guardar Cambios</button>
            </div>
          </div>
        </footer>
      </main>

      {/* MODAL EMERGENTE REAL */}
      {newsToDelete && (
        <div className="modal-emergency-overlay">
          <div className="modal-emergency-box">
            <div className="modal-icon-warn" style={{color: '#ffcc00', marginBottom: '20px'}}><AlertTriangle size={64} /></div>
            <h3>¿Borrar Artículo?</h3>
            <p>Se eliminará definitivamente el artículo: <strong>"{newsToDelete.title}"</strong>. Esta acción no se puede deshacer.</p>
            <div className="modal-emergency-btns">
              <button className="btn-modal-cancel" onClick={() => setNewsToDelete(null)}>Cancelar</button>
              <button className="btn-modal-delete" onClick={confirmDelete}>Sí, Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {message.text && <div className={`status-message ${message.type} floating`}>{message.text}</div>}
    </div>
  );
};

export default NewsManager;
