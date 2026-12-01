import { Component, type ReactNode } from 'react'

/** Se uma tela quebrar, mostra uma saída em vez de uma página em branco. Os dados continuam salvos. */
export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { error: Error | null; key?: string }
> {
  state: { error: Error | null; key?: string } = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  static getDerivedStateFromProps(
    props: { resetKey?: string },
    state: { error: Error | null; key?: string },
  ) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey }
    return null
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto max-w-[480px] px-5 pt-16">
        <h1 className="text-[24px] font-bold">Esta tela não abriu.</h1>
        <p className="text-label-2 mt-2">
          Seus dados continuam salvos. Recarregue o app; se continuar, faça um backup em Ajustes.
        </p>
        <pre className="bg-surface text-label-2 mt-4 overflow-auto rounded-xl p-3 text-[12px]">
          {this.state.error.message}
        </pre>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            className="bg-lime text-on-lime h-11 rounded-full px-5 font-semibold"
            onClick={() => location.reload()}
          >
            Recarregar
          </button>
          <a
            href="#/"
            className="bg-surface inline-flex h-11 items-center rounded-full px-5 font-semibold"
          >
            Ir para o início
          </a>
        </div>
      </div>
    )
  }
}
