-- SQL para Supabase - Tabla de Productos (Versión Idempotente)

-- 1. Crear la tabla si no existe
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL, -- Mapeado de "CLAVE"
  name TEXT NOT NULL,       -- Mapeado de "DESCRIPCION"
  price NUMERIC DEFAULT 0,  -- Mapeado de "PRECIO 1"
  stock NUMERIC DEFAULT 0,  -- Mapeado de "EXIST."
  image_url TEXT,           -- Casilla para enlace de imagen
  category TEXT,            -- Mapeado de "CATEGORIA"
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Habilitar RLS
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- 3. Limpiar políticas antiguas para evitar errores de duplicado
DROP POLICY IF EXISTS "Permitir lectura pública de productos" ON products;
DROP POLICY IF EXISTS "Permitir gestión a usuarios autenticados" ON products;
DROP POLICY IF EXISTS "Permitir gestión total pública" ON products;

-- 4. Crear nuevas políticas
-- Permitir lectura a todos
CREATE POLICY "Permitir lectura pública de productos" 
ON products FOR SELECT 
USING (true);

-- Permitir gestión total (Desarrollo local)
CREATE POLICY "Permitir gestión total pública" 
ON products FOR ALL 
USING (true)
WITH CHECK (true);

-- 5. Trigger para el timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- El trigger no permite 'IF NOT EXISTS' de forma directa, así que lo borramos y creamos
DROP TRIGGER IF EXISTS update_products_updated_at ON products;
CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
