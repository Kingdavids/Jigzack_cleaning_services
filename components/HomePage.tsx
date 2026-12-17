'use client';

import Image from "next/image";
import Link from "next/link";
import useAuth from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { ArrowRight, BellRing, CalendarDays, Camera, Phone, ReceiptText, Truck } from "lucide-react";
import About from "@/components/About";
import { BUSINESS } from "@/lib/config/business";
import { ChristmasChip } from "@/components/christmas/Christmas";

const CITIES = BUSINESS.cities.join(" & ");

const STATS = [
    { value: "2,450+", label: "Homes and domestic facilities serviced" },
    { value: "680+", label: "Commercial facilities serviced" },
    { value: `${BUSINESS.cities.length} cities`, label: CITIES },
];

const STEPS = [
    { title: "Sign up", text: "Tell us about your property. Commercial sites are inspected before we quote." },
    { title: "Get your days", text: "We set your pickups on a fixed schedule, and you can see every date." },
    { title: "We collect", text: "Your crew tells you when they are on the way, so your waste is out in time." },
    { title: "Pay with ease", text: "Pay by bank transfer. Your invoices and receipts stay in your account." },
];

const PERKS = [
    { icon: BellRing, title: "An alert when we set off", text: "Know the crew is coming before the truck reaches your gate." },
    { icon: CalendarDays, title: "Every pickup date", text: "Your upcoming days, and when you were last serviced." },
    { icon: ReceiptText, title: "Invoices and receipts", text: "See what you owe, send proof of payment and keep your receipts." },
    { icon: Camera, title: "Photos of the work", text: "Before and after pictures from your service days." },
];

const GALLERY = [
    { src: "/images/field/plastics-truck.jpg", alt: "Truck loaded with bagged plastics", caption: "Bagged plastics", span: "col-span-2 row-span-2" },
    { src: "/images/field/estate-collection.jpg", alt: "Bin collection on an estate street", caption: "Estate collection", span: "row-span-2" },
    { src: "/images/field/commercial-bins-3.jpg", alt: "Large commercial bins beside the truck", caption: "Commercial bins", span: "" },
    { src: "/images/field/notice-crew.jpg", alt: "Crew member in a hi-vis vest posting a notice", caption: "Notices", span: "" },
    { src: "/images/field/commercial-bins-1.jpg", alt: "Crew emptying commercial bins into the truck", caption: "Emptying the bins", span: "col-span-2" },
    { src: "/images/field/roadside-2.jpg", alt: "Crew clearing roadside waste", caption: "Roadside clearing", span: "col-span-2" },
];

// The line under the headline: a nod to the name.
function Zigzag({ className }: { className?: string }) {
    return (
        <svg aria-hidden viewBox="0 0 240 16" preserveAspectRatio="none" className={className}>
            <polyline
                className="zigzag-draw"
                points="2,12 22,4 42,12 62,4 82,12 102,4 122,12 142,4 162,12 182,4 202,12 222,4 238,11"
                pathLength={1}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function Hero() {
    return (
        <section className="relative overflow-hidden px-6 pb-16 pt-6 md:px-10 lg:pb-20 lg:pt-10">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_55%_at_80%_35%,rgba(251,191,36,0.20),transparent),radial-gradient(35%_40%_at_5%_90%,rgba(16,185,129,0.12),transparent)]" />

            <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
                <div className="animate-riseIn text-center lg:text-left">
                    <ChristmasChip className="mb-3 max-lg:mx-auto" />
                    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 py-1.5 pl-2 pr-4 text-xs font-semibold text-emerald-300">
                        <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-[#fff]">
                            <Image src={BUSINESS.regulator.logo} alt="" width={24} height={24} className="h-5 w-5 object-contain" />
                        </span>
                        {BUSINESS.regulator.short} approved waste collector
                    </span>

                    <h1 className="mt-7 text-5xl font-extrabold leading-[0.98] tracking-tight md:text-7xl">
                        Bins out.
                        <span className="mt-1 block">
                            <span className="relative inline-block text-amber-300">
                                We&apos;ve got it.
                                <Zigzag className="absolute -bottom-3 left-0 h-3 w-full md:-bottom-4 md:h-4" />
                            </span>
                        </span>
                    </h1>

                    <p className="mx-auto mt-9 max-w-md text-lg leading-relaxed text-white/70 md:text-xl lg:mx-0">
                        {BUSINESS.name} collects waste from homes and businesses in {BUSINESS.cities.join(" and ")}, on a fixed schedule.
                    </p>

                    <div className="mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                        <Link
                            href="/auth"
                            className="group inline-flex items-center gap-2 rounded-full bg-amber-400 px-7 py-4 font-bold text-black shadow-lg shadow-amber-500/25 transition hover:bg-amber-300"
                        >
                            Get started
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </Link>
                        <Link href="/services" className="rounded-full border border-white/15 px-7 py-4 font-semibold transition hover:bg-white/10">
                            See our services
                        </Link>
                    </div>
                </div>

                <div className="relative mx-auto w-full max-w-md pb-14 pt-10 lg:max-w-none">
                    <div className="relative aspect-square rotate-2 overflow-hidden rounded-[2.5rem] shadow-2xl shadow-black/30">
                        <Image
                            src="/images/field/truck-rain.jpg"
                            alt={`${BUSINESS.name} truck and crew collecting in the rain`}
                            fill
                            sizes="(min-width: 1024px) 34rem, 90vw"
                            className="object-cover"
                            loading="eager"
                            fetchPriority="high"
                        />
                    </div>

                    <div className="absolute bottom-0 -left-2 w-2/5 -rotate-6 rounded-2xl bg-[#fff] p-2 shadow-xl shadow-black/30 md:-left-6">
                        <div className="relative aspect-square overflow-hidden rounded-xl">
                            <Image
                                src="/images/field/crew-rain-bin.jpg"
                                alt="Crew member in a yellow raincoat bringing a bin back"
                                fill
                                sizes="14rem"
                                className="object-cover"
                                loading="eager"
                            />
                        </div>
                    </div>

                    <div aria-hidden className="home-float absolute right-0 top-0 flex items-center gap-3 rounded-2xl bg-[#fff] px-4 py-3 shadow-xl shadow-black/30 md:-right-4">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400">
                            <Truck className="h-5 w-5 text-black" />
                        </span>
                        <span className="text-left">
                            <span className="block text-sm font-bold text-[#15171c]">Your crew is on the way</span>
                            <span className="block text-xs text-[#15171c]/60">Please put your waste out</span>
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
}

function HowItWorks() {
    return (
        <section className="border-t border-white/10 px-6 py-20 md:px-10 md:py-24">
            <div className="mx-auto max-w-6xl">
                <div className="mx-auto max-w-2xl text-center">
                    <h2 className="text-3xl font-extrabold tracking-tight md:text-5xl">How it works</h2>
                    <div className="mt-4 text-white/60">
                        <About />
                    </div>
                </div>

                <div className="relative mt-14">
                    {/* The zigzag path between the steps, laptop width and up. */}
                    <svg aria-hidden viewBox="0 0 100 112" preserveAspectRatio="none" className="absolute inset-x-0 top-0 hidden h-28 w-full lg:block">
                        <polyline
                            points="12.5,28 37.5,84 62.5,28 87.5,84"
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="3"
                            strokeDasharray="2 10"
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                        />
                    </svg>

                    <ol className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
                        {STEPS.map((step, index) => (
                            <li key={step.title} className={`home-reveal lg:px-3 ${index % 2 ? "lg:pt-14" : ""}`}>
                                <span className="mx-auto hidden h-14 w-14 items-center justify-center rounded-full bg-amber-400 text-xl font-extrabold text-black shadow-lg shadow-amber-500/30 lg:flex">
                                    {index + 1}
                                </span>
                                <div className="h-full rounded-3xl border border-white/10 bg-white/[0.03] p-6 lg:mt-5 lg:h-auto lg:text-center">
                                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-400 font-extrabold text-black lg:hidden">
                                        {index + 1}
                                    </span>
                                    <h3 className="text-lg font-bold">{step.title}</h3>
                                    <p className="mt-2 text-sm leading-relaxed text-white/60">{step.text}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}

function Numbers() {
    return (
        <section className="border-y border-white/10 bg-[#06060a] px-6 py-14 md:px-10">
            <dl className="mx-auto grid max-w-6xl gap-10 text-center md:grid-cols-3">
                {STATS.map((stat) => (
                    <div key={stat.value} className="home-reveal flex flex-col">
                        <dt className="order-2 mt-2 text-sm text-white/55">{stat.label}</dt>
                        <dd className="text-5xl font-extrabold tracking-tight text-amber-300 md:text-6xl">{stat.value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function Account() {
    return (
        <section className="overflow-hidden px-6 py-20 md:px-10 md:py-28">
            <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2">
                <div>
                    <h2 className="text-3xl font-extrabold tracking-tight md:text-5xl">
                        Know when we&apos;re <span className="text-amber-300">coming.</span>
                    </h2>
                    <p className="mt-4 max-w-md text-white/60">Every customer gets an account that works on any phone.</p>

                    <ul className="mt-10 grid gap-7 sm:grid-cols-2">
                        {PERKS.map((perk) => (
                            <li key={perk.title} className="home-reveal">
                                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15">
                                    <perk.icon className="h-5 w-5 text-amber-300" />
                                </span>
                                <h3 className="mt-3 font-bold">{perk.title}</h3>
                                <p className="mt-1 text-sm leading-relaxed text-white/55">{perk.text}</p>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* A drawing of the customer's home screen with made-up details. */}
                <figure className="relative mx-auto w-full max-w-[19rem]">
                    <div aria-hidden className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgba(251,191,36,0.25),transparent)]" />
                    <div aria-hidden className="relative rounded-[2.75rem] border-[10px] border-[#1c1d22] bg-[#0a0a0b] p-4 shadow-2xl shadow-black/40">
                        <div className="mx-auto mb-4 h-1.5 w-20 rounded-full bg-white/15" />

                        <div className="rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3">
                            <p className="flex items-center gap-2 text-sm font-bold text-amber-200">
                                <Truck className="h-4 w-4" />
                                Your crew is on the way
                            </p>
                            <p className="mt-1 text-xs text-white/60">Please make sure your waste is out.</p>
                        </div>

                        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                            <p className="text-xs text-white/50">To pay now</p>
                            <p className="mt-1 text-2xl font-extrabold text-emerald-300">All paid up</p>
                        </div>

                        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                            <p className="text-xs text-white/50">Next pickup</p>
                            <p className="mt-1 text-lg font-bold">Thursday</p>
                            <p className="text-xs text-white/50">Every week</p>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3">
                            {[
                                { icon: Camera, label: "Service photos" },
                                { icon: ReceiptText, label: "Receipts" },
                            ].map((tile) => (
                                <div key={tile.label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                                    <tile.icon className="h-4 w-4 text-amber-300" />
                                    <p className="mt-2 text-xs font-semibold">{tile.label}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                    <figcaption className="relative mt-4 text-center text-xs text-white/40">An example of a customer&apos;s screen</figcaption>
                </figure>
            </div>
        </section>
    );
}

function Gallery() {
    return (
        <section className="px-6 pb-20 md:px-10 md:pb-28">
            <div className="mx-auto max-w-6xl">
                <h2 className="text-3xl font-extrabold tracking-tight md:text-5xl">Our crews at work</h2>
                <p className="mt-3 text-white/60">Photos from collections in Lagos.</p>

                <div className="mt-10 grid auto-rows-[9.5rem] grid-cols-2 gap-3 md:auto-rows-[13rem] md:grid-cols-4 md:gap-4">
                    {GALLERY.map((photo) => (
                        <figure key={photo.src} className={`keep-dark group relative overflow-hidden rounded-3xl ${photo.span}`}>
                            <Image
                                src={photo.src}
                                alt={photo.alt}
                                fill
                                sizes="(min-width: 768px) 36rem, 100vw"
                                className="object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                            <figcaption className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                                {photo.caption}
                            </figcaption>
                        </figure>
                    ))}
                </div>
            </div>
        </section>
    );
}

function Closing() {
    return (
        <section className="px-6 pb-20 md:px-10 md:pb-28">
            <div className="mx-auto max-w-6xl rounded-[2.5rem] bg-amber-400 px-6 py-16 text-center text-black md:py-20">
                <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight md:text-5xl">Ready for a cleaner compound?</h2>
                <p className="mx-auto mt-4 max-w-md text-black/70">Sign up online, or call us and we will take you through it.</p>

                <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                    <Link
                        href="/auth"
                        className="keep-dark inline-flex items-center gap-2 rounded-full bg-black px-7 py-4 font-bold text-white transition hover:bg-black/80"
                    >
                        Get started
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                    <a
                        href={BUSINESS.contact.phone.href}
                        className="inline-flex items-center gap-2 rounded-full border-2 border-black/80 px-7 py-3.5 font-bold transition hover:bg-black/10"
                    >
                        <Phone className="h-4 w-4" />
                        {BUSINESS.contact.phone.display}
                    </a>
                </div>
            </div>
        </section>
    );
}

export default function HomePage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    if (loading && user) {
        router.push("/auth");
        return null;
    }

    return (
        <main>
            <Hero />
            <HowItWorks />
            <Numbers />
            <Account />
            <Gallery />
            <Closing />
        </main>
    );
}
