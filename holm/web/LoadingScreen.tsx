export function LoadingScreen({message}:{message:string}) {
  return <main className="editor-loading"><div className="editor-loading-content" role="status">
    <span className="editor-loading-mark" aria-hidden="true" />
    <span>{message}</span>
  </div></main>;
}
