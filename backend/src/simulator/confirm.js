// An alert opens or closes only when the last N readings agree (stops flicker).
function confirm(evaluations, n = 3) {
  const recent = evaluations.slice(-n);
  const latest = recent[recent.length - 1];
  const parameters = {};
  for (const [name, p] of Object.entries(latest.parameters)) {
    const agree = recent.length === n && recent.every((e) => e.parameters[name]?.breach === p.breach);
    parameters[name] = { ...p, evaluated: p.evaluated && agree };
  }
  return { ...latest, parameters };
}
module.exports = { confirm };
