export function stateLabel(state: string): string {
  switch (state) {
    case "running":
      return "em execução";
    case "available":
      return "disponível";
    case "down":
      return "parado";
    default:
      return state;
  }
}
