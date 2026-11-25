export function ModuleScreen({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <main className="flex flex-col gap-5 p-4 md:p-6">
      <h1 className="text-3xl font-black tracking-tight text-[#1d201f]">{title}</h1>
      <section className="rounded-xl bg-white p-8 shadow-sm ring-1 ring-black/5">
        <p className="max-w-2xl text-[#5b625f]">{description}</p>
      </section>
    </main>
  )
}
