import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="not-found">
      <img className="not-found-art" src={`${import.meta.env.BASE_URL}tocororo.webp`} alt="" width={150} height={177} />
      <div className="not-found-code">404</div>
      <h1>Esta página se fue pa’ la Yuma</h1>
      <p>La buscamos por todo el barrio y nada: puede que la hayan movido o que nunca existiera.</p>
      <div className="not-found-actions">
        <Link to="/" className="btn btn-primary btn-lg">
          Volver al inicio
        </Link>
        <Link to="/buscar" className="btn btn-light btn-lg">
          Ver anuncios <ArrowRight size={17} />
        </Link>
      </div>
    </div>
  )
}
