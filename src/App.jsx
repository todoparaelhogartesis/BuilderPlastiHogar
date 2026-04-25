import React, { useState } from 'react';
import { ShoppingBag, Newspaper, Sparkles, MessageSquare } from 'lucide-react';
import ProductsManager from './components/ProductsManager';
import NewsManager from './components/NewsManager';
import RecommendationsManager from './components/RecommendationsManager';
import './index.css';

function App() {
  const [activeSection, setActiveSection] = useState(() => {
    return localStorage.getItem('activeSection') || null;
  });

  const handleSectionChange = (section) => {
    setActiveSection(section);
    if (section) {
      localStorage.setItem('activeSection', section);
    } else {
      localStorage.removeItem('activeSection');
    }
  };

  const categories = [
    {
      id: 'productos',
      title: 'Productos',
      description: 'Gestiona el inventario de artículos plásticos, organizadores y menaje para el hogar.',
      icon: <ShoppingBag size={32} />,
      color: 'primary'
    },
    {
      id: 'noticias',
      title: 'Noticias',
      description: 'Publica anuncios corporativos, nuevos lanzamientos y eventos de PlastiHogar.',
      icon: <Newspaper size={32} />,
      color: 'secondary'
    },
    {
      id: 'recomendaciones',
      title: 'Recomendaciones',
      description: 'Configura sugerencias personalizadas de limpieza y organización para clientes.',
      icon: <Sparkles size={32} />,
      color: 'accent'
    },
    {
      id: 'mensajes',
      title: 'Contactos y Mensajes',
      description: 'Atiende consultas de clientes y gestiona la base de datos de contactos.',
      icon: <MessageSquare size={32} />,
      color: 'success'
    }
  ];

  if (activeSection === 'productos') {
    return <ProductsManager onBack={() => handleSectionChange(null)} />;
  }

  if (activeSection === 'noticias') {
    return <NewsManager onBack={() => handleSectionChange(null)} />;
  }

  if (activeSection === 'recomendaciones') {
    return <RecommendationsManager onBack={() => handleSectionChange(null)} />;
  }

  return (
    <div className="app-container">
      <header className="header">
        <h1>Plasti<span>Hogar</span> Builder</h1>
        <p>Panel de administración oficial para la gestión de productos y contenido digital.</p>
      </header>

      <main className="builder-grid">
        {categories.map((cat) => (
          <div 
            key={cat.id} 
            className="builder-card" 
            id={`card-${cat.id}`}
            onClick={() => handleSectionChange(cat.id)}
          >
            <div className="card-icon">
              {cat.icon}
            </div>
            <h2>{cat.title}</h2>
            <p>{cat.description}</p>
          </div>
        ))}
      </main>
    </div>
  );
}

export default App;
