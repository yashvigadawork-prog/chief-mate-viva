// The exam room: dark, neutral and quiet. Nothing here borrows from the maritime theme.
export default function ExamLayout({ children }: { children: React.ReactNode }) {
  return <div className="exam-room min-h-screen">{children}</div>;
}
