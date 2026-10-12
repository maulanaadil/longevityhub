// Unique synthetic member for each run (avoids duplicate detection across runs).
function digits(n) {
  var s = "";
  for (var i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
  return s;
}
var tag = digits(4);
output.member = {
  phone: "0812" + digits(8),
  password: "Member-Demo-2026!",
  name: "Demo Maestro " + tag,
  birthDate: "19" + (50 + Math.floor(Math.random() * 49)) + "-0" + (1 + Math.floor(Math.random() * 9)) + "-1" + Math.floor(Math.random() * 9),
  identityNumber: "3171" + digits(12),
  emergencyPhone: "0813" + digits(8),
};
