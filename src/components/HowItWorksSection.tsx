export function HowItWorksSection() {
  const steps = [
    {
      index: '01.',
      title: 'Templates & styling',
      description:
        'Generate QR codes for URLs, Wi-Fi networks, contact cards, or emails—with optional custom colors and a center lock badge or logo.',
    },
    {
      index: '02.',
      title: 'Locked on your device',
      description:
        'Toggle encryption on to lock content with AES-256-GCM before rendering, plus optional public hints, expiration dates, and key card downloads.',
    },
    {
      index: '03.',
      title: 'Scan & unlock safely',
      description:
        'Without the key, scanners only see encrypted text (or a direct unlock link). Scan with the camera, upload the image, or paste the code in Unlock QR.',
    },
  ];

  return (
    <section
      id="how-it-works"
      className="mt-20 border-t border-[#1f1f24] pt-14"
      aria-labelledby="how-it-works-title"
    >
      <div className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#60a5fa]">Optional protection</p>
          <h2
            id="how-it-works-title"
            className="mt-1 font-display text-2xl font-bold tracking-[-0.02em] text-white"
          >
            How key-protected QR codes work
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-[#a1a1aa]">
          Keep your encryption key safe. There is no recovery option if the key is lost.
        </p>
      </div>

      <div className="grid gap-10 md:grid-cols-3 md:gap-8">
        {steps.map((step) => (
          <div key={step.index} className="border-t border-[#232329] pt-5">
            <p className="font-mono text-xs tabular-nums text-[#60a5fa]">{step.index}</p>
            <h3 className="mt-2.5 font-display text-base font-bold text-white">
              {step.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa]">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
