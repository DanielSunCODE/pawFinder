// Proyecto 3: corregir y borrar un registro. Cada botón dice qué permiso pide (editar, borrar)
// y se apaga si Prolog contesta que el usuario no lo tiene. Aun así, el backend vuelve a
// preguntar al guardar: si alguien se salta la página, el servicio contesta 401/403.
import { CircleAlert, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, mensajeDeError, type Perrito } from '../api'
import { MAX_LARGO_NOMBRE } from '../utils/validacion'
import { motivoSinPermiso, usePermisos } from './Permisos'

interface Props {
  perrito: Perrito
  alCorregir: () => void
  alBorrar: () => void
}

export function AccionesPerrito({ perrito, alCorregir, alBorrar }: Props) {
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState(perrito.nombre)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { usuario, puede } = usePermisos()
  const puedeEditar = puede('editar')
  const puedeBorrar = puede('borrar')

  async function ejecutar(accion: () => Promise<void>) {
    setEnviando(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setEnviando(false)
    }
  }

  function guardar(evento: FormEvent) {
    evento.preventDefault()
    // Validación en el navegador; el backend vuelve a validar con Zod.
    const limpio = nombre.trim()
    if (!limpio) return setError('Falta el nombre (sólo espacios no cuenta).')
    if (limpio.length > MAX_LARGO_NOMBRE) return setError(`El nombre puede tener máximo ${MAX_LARGO_NOMBRE} letras.`)
    void ejecutar(async () => {
      await api.corregirNombre(perrito.id, limpio)
      setEditando(false)
      alCorregir()
    })
  }

  function borrar() {
    if (!window.confirm(`¿Borrar el registro de ${perrito.nombre}? No se puede deshacer.`)) return
    void ejecutar(async () => {
      await api.borrarPerrito(perrito.id)
      alBorrar()
    })
  }

  return (
    <section className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4.5" aria-label="Corregir o borrar">
      <h2 className="text-sm font-extrabold tracking-wider text-texto-suave uppercase">Corregir o borrar</h2>

      {editando ? (
        <form className="flex flex-wrap gap-2.5" onSubmit={guardar}>
          <label className="sr-only" htmlFor="nombre-corregido">
            Nombre correcto
          </label>
          <input
            id="nombre-corregido"
            className="h-12 min-w-0 flex-[1_1_180px] rounded-full border-[1.5px] border-borde-fuerte bg-superficie px-4 font-semibold"
            value={nombre}
            maxLength={MAX_LARGO_NOMBRE + 10}
            onChange={(evento) => setNombre(evento.target.value)}
            autoFocus
          />
          <button type="submit" className="boton boton--primario" disabled={enviando || !puedeEditar}>
            Guardar
          </button>
          <button type="button" className="boton boton--secundario" onClick={() => setEditando(false)} disabled={enviando}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2.5 [&>*]:flex-[1_1_160px]">
          <button
            type="button"
            className="boton boton--secundario disabled:opacity-40"
            onClick={() => setEditando(true)}
            disabled={enviando || !puedeEditar}
            title={puedeEditar ? undefined : motivoSinPermiso(usuario, 'editar')}
          >
            <Pencil size={18} aria-hidden="true" /> Corregir nombre
          </button>
          <button
            type="button"
            className="boton boton--secundario text-error! disabled:opacity-40"
            onClick={borrar}
            disabled={enviando || !puedeBorrar}
            title={puedeBorrar ? undefined : motivoSinPermiso(usuario, 'borrar')}
          >
            <Trash2 size={18} aria-hidden="true" /> Borrar
          </button>
        </div>
      )}

      {error && (
        <p className="flex items-start gap-2 font-semibold text-error" role="alert">
          <CircleAlert size={20} className="shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
    </section>
  )
}
