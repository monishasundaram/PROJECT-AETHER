import { Component, type ErrorInfo, type ReactNode } from 'react'
import { createLogger } from '@aether/shared'

const log = createLogger('ui')

interface Props {
  label: string
  children: ReactNode
}
interface State {
  error: Error | null
}

/** Keeps one failing panel from taking the whole app down. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    log.error(`${this.props.label} crashed: ${error.message}`, info.componentStack?.split('\n')[1]?.trim() ?? '')
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="crash">
        <div className="detail-title">{this.props.label} hit a problem</div>
        <p className="muted">{this.state.error.message}</p>
        <p className="muted">Details are in the Monitor tab's log. The rest of AETHER is still running.</p>
        <button onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    )
  }
}