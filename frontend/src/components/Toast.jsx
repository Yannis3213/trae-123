export default function Toast({ msg, type }) {
  return <div class={`toast ${type}`}>{msg}</div>;
}
