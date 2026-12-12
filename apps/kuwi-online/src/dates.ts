export function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function lastWeek(today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today + "T12:00:00");
    date.setDate(date.getDate() - 6 + i);
    return dateKey(date);
  });
}
