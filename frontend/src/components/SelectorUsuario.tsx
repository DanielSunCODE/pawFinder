// Proyecto 3: selector "Entrar como…". Las opciones salen de Prolog (GET /rbac/usuarios).
// Aquí no hay ningún nombre ni rol escritos, y la página no decide nada: sólo recuerda
// a quién se escogió para mandarlo en X-Usuario.
import { UserRound } from 'lucide-react'
import { listarUsuariosRbac } from '../api/rbac'
import { cambiarUsuario } from '../api/sesion'
import { useAsync } from '../hooks/useAsync'
import { useUsuario } from '../hooks/useUsuario'

export function SelectorUsuario() {
  const usuario = useUsuario()
  const { datos: usuarios, error } = useAsync(listarUsuariosRbac, [])

  return (
    <label className="flex items-center gap-2 text-sm font-bold text-texto-suave" title={error ?? undefined}>
      <UserRound size={18} aria-hidden="true" />
      <span className="hidden lg:inline">Entrar como</span>
      <select
        aria-label="Entrar como"
        className="select-flecha h-10 max-w-44 rounded-full border-[1.5px] border-borde bg-superficie pr-10 pl-3.5 font-semibold text-texto"
        value={usuario}
        onChange={(evento) => cambiarUsuario(evento.target.value)}
      >
        <option value="">Nadie</option>
        {(usuarios ?? []).map(({ usuario: nombre, rol }) => (
          <option key={nombre} value={nombre}>
            {nombre} ({rol})
          </option>
        ))}
      </select>
    </label>
  )
}
