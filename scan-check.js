// Require consecutive camera frames. A lost frame or changed identity restarts the count.
export function stableFrame(state, read) {
  if (!read.ok) { state.signature = ''; state.frames = 0; return false; }
  const sig = JSON.stringify([read.qr?.examId, read.qr?.studentId, read.no, read.unclearNo,
    read.booklet, read.unclearBooklet, read.marks, read.lowContrast, read.faint]);
  state.frames = sig === state.signature ? state.frames + 1 : 1;
  state.signature = sig;
  return state.frames >= 3;
}
