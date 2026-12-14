export type ThemeMode = "dark" | "light";
export type LanguageCode = "es" | "en";
export type RolNombre = "admin" | "cliente";

export type EstadoSesion =
  | "pendiente_confirmacion"
  | "agendada"
  | "en_seleccion"
  | "en_edicion"
  | "completada"
  | "cancelada";

export type TipoFoto = "prueba" | "editada";

export interface Rol {
  id: number;
  nombre: RolNombre;
  descripcion: string | null;
}

export interface Usuario {
  id: number;
  correo: string;
  nombre: string;
  telefono: string | null;
  avatar_url: string | null;
  idioma: LanguageCode;
  tema: ThemeMode;
  activo: boolean;
  creado_en: string;
  rol: Rol;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  usuario: Usuario;
}

export interface TasaCambio {
  id: number;
  valor_bs_por_usd: string | number;
  activa: boolean;
  fecha: string;
}

export interface Categoria {
  id: number;
  nombre_es: string;
  nombre_en: string;
  descripcion_es: string | null;
  descripcion_en: string | null;
  imagen_portada_url: string | null;
  activo: boolean;
}

export interface Paquete {
  id: number;
  categoria_id: number;
  titulo_es: string;
  titulo_en: string;
  descripcion_es: string | null;
  descripcion_en: string | null;
  precio_usd: string | number;
  precio_bs: string | number | null;
  duracion_minutos: number;
  max_personas: number;
  fotos_incluidas: number;
  precio_foto_extra_usd: string | number;
  porcentaje_domicilio: string | number;
  es_promocion: boolean;
  fecha_fin_promocion: string | null;
  activo: boolean;
}

export interface Extra {
  id: number;
  nombre_es: string;
  nombre_en: string;
  descripcion_es: string | null;
  precio_usd: string | number;
  activo: boolean;
}

export interface FotoPortafolio {
  id: number;
  sesion_id: number;
  nombre_archivo: string;
  tipo: TipoFoto;
  url_imagen: string | null;
  url_miniatura: string | null;
  creado_en: string;
}

export interface FotoSesion {
  id: number;
  sesion_id: number;
  tipo: TipoFoto;
  nombre_archivo: string;
  url_miniatura: string | null;
  url_marca_agua: string | null;
  url_original: string | null;
  seleccionada_cliente: boolean;
  es_extra: boolean;
  publicada_portafolio: boolean;
  activo: boolean;
  creado_en: string;
}

export interface SesionFotografica {
  id: number;
  cliente_id: number;
  paquete_id: number;
  codigo_sesion: string;
  estado: EstadoSesion;
  es_domicilio: boolean;
  fecha_sesion: string;
  fecha_entrega_estimada: string | null;
  total_usd: string | number;
  total_bs: string | number;
  saldo_pendiente_usd: string | number;
  notas_cliente: string | null;
  creada_por_admin: boolean;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface SesionDetalle extends SesionFotografica {
  fotos_incluidas: number | null;
  fotos: FotoSesion[];
}

export interface DescargaFoto {
  id: number;
  nombre_archivo: string;
  url_descarga: string;
}

export interface DescargasSesion {
  sesion_id: number;
  codigo_sesion: string;
  saldo_pendiente_usd: string | number;
  archivos: DescargaFoto[];
}

export interface Notificacion {
  id: number;
  usuario_id: number;
  titulo_es: string;
  titulo_en: string;
  mensaje_es: string;
  mensaje_en: string;
  leida: boolean;
  enlace: string | null;
  creado_en: string;
}

export interface ChatbotResponse {
  respuesta: string;
  rol_detectado: "visitante" | "cliente" | "admin";
  idioma: LanguageCode;
  datos_contexto: Record<string, unknown>;
}
