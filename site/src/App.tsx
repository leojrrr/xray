import { useEffect, useState } from 'react'
import { BadgeCheck, Bookmark, ChartNoAxesColumn, CircleSlash2, Download, Ellipsis, Heart, MessageCircle, Repeat2, Share } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

const DOWNLOAD = 'https://github.com/leoacb2/xray/releases/latest/download/xray.zip'
const REPO = 'https://github.com/leoacb2/xray'

// A real post (numbers as of Dec 20, 2026). Its banger score from the extension's own formula: 0.71.
const POST = {
  url: 'https://x.com/leojrr/status/1960975155993133345',
  name: 'leo',
  handle: 'leojrr',
  date: 'Aug 28, 2025',
  avatar: 'https://pbs.twimg.com/profile_images/1853329830500335616/twg9QLo0_bigger.jpg',
  text: 'unpopular opinion: if you spend enough time vibe coding, you’ll eventually learn to code',
  replies: '542', reposts: '225', likes: '4.9K', views: '464.8K', bookmarks: '493',
  banger: 0.71,
}
// The banger bar's gradient, as in the extension: the fill reveals more of it as the score rises.
const BANGER = 'linear-gradient(90deg,#3d4a56 0%,#1d9bf0 31%,#7856ff 40%,#f91880 56%,#ff7a00 66%,#ffd400 100%)'

// X's light theme, so the mock reads as a real post.
const X_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

function Action({ icon: Icon, count, show = true }: { icon: typeof Heart; count?: string; show?: boolean }) {
  return (
    <span className="flex items-center text-[#536471] dark:text-[#71767b]">
      <Icon className="size-4 sm:size-[18.75px]" strokeWidth={1.7} />
      {count && (
        <span className={cn('ps-1 text-xs tabular-nums sm:text-[13px] transition-opacity duration-500', !show && 'opacity-0')}>
          {count}
        </span>
      )}
    </span>
  )
}

// The example post, laid out like a post on X. With Xray on, the views cell slides in after
// likes (as the extension inserts it), the bookmark count appears and the divider becomes the banger bar.
function SamplePost() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 1200)
    return () => clearTimeout(t)
  }, [])

  return (
    <Card className="relative w-full max-w-[560px] gap-0 overflow-hidden p-0 text-left">
      <div className="flex items-center justify-between border-b px-3 py-2.5 sm:px-4">
        <span className="text-sm font-medium">Home</span>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          Xray
          <Switch checked={on} onCheckedChange={setOn} aria-label="Turn Xray on or off" />
        </label>
      </div>

      <article className="flex gap-2 px-3 pt-3 pb-3 text-[#0f1419] sm:px-4 dark:text-[#e7e9ea]" style={{ fontFamily: X_FONT }}>
        <img src={POST.avatar} alt="" className="size-10 shrink-0 rounded-full bg-[#eff3f4] dark:bg-[#2f3336]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1 text-[15px] leading-5">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <span className="font-bold">{POST.name}</span>
              <BadgeCheck className="size-[18px] shrink-0 fill-[#1d9bf0] text-white" strokeWidth={2.2} aria-label="Verified" />
              <a href={POST.url} className="truncate text-[#536471] dark:text-[#71767b] hover:underline">@{POST.handle} · {POST.date}</a>
            </div>
            <Ellipsis className="size-[18.75px] shrink-0 text-[#536471] dark:text-[#71767b]" strokeWidth={1.6} />
          </div>
          <p className="text-[15px] leading-5">{POST.text}</p>

          <div className="-mx-1 mt-3 flex h-5 items-center sm:-mx-2">
            <div className="min-w-fit flex-1 px-1 sm:px-2"><Action icon={MessageCircle} count={POST.replies} /></div>
            <div className="min-w-fit flex-1 px-1 sm:px-2"><Action icon={Repeat2} count={POST.reposts} /></div>
            <div className="min-w-fit flex-1 px-1 sm:px-2"><Action icon={Heart} count={POST.likes} /></div>
            <div
              className={cn('overflow-hidden whitespace-nowrap transition-[flex-grow,opacity] duration-500 ease-out',
                on ? 'min-w-fit flex-1 px-1 opacity-100 sm:px-2' : 'w-0 grow-0 opacity-0')}
              style={{ flexBasis: 0 }}
              aria-hidden={!on}
            >
              <Action icon={ChartNoAxesColumn} count={POST.views} />
            </div>
            <div className="flex shrink-0 items-center gap-2.5 px-1 sm:gap-4 sm:px-2">
              {/* Like X's own mobile layout, the Grok button is dropped on narrow screens. */}
              <span className="hidden sm:flex"><Action icon={CircleSlash2} /></span>
              <Action icon={Bookmark} count={on ? POST.bookmarks : undefined} />
              <Action icon={Share} />
            </div>
          </div>
        </div>
      </article>

      <div
        className={cn('absolute inset-x-0 bottom-0 h-[3px] bg-[#eff3f4] dark:bg-[#2f3336] transition-opacity duration-300', !on && 'opacity-0')}
        aria-hidden="true"
      >
        <div
          className="h-full drop-shadow-[0_0_4px_rgba(255,150,0,0.8)] transition-[clip-path] duration-1000 ease-out motion-reduce:transition-none"
          style={{ background: BANGER, clipPath: `inset(0 ${on ? (1 - POST.banger) * 100 : 100}% 0 0 round 0 3px 3px 0)` }}
        />
      </div>
    </Card>
  )
}

const STEPS = [
  'Unzip the download',
  <>Go to <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px] sm:bg-transparent sm:p-0 sm:font-sans sm:text-sm">chrome://extensions</code></>,
  'Turn on Developer mode',
  'Click Load unpacked and pick the folder',
]

export default function App() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between px-5 py-5 text-sm sm:px-10">
        <span className="font-semibold tracking-tight">Xray</span>
        <a href={REPO} className="text-muted-foreground transition-colors hover:text-foreground">GitHub</a>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-5 pt-12 pb-12 text-center sm:pt-0 sm:pb-16">
        <h1 className="text-[clamp(48px,12.5vw,68px)] sm:text-[clamp(48px,6vw,68px)] leading-none font-semibold tracking-tighter text-balance">
          See through every{' '}
          <svg viewBox="0 0 24 24" role="img" aria-label="X" className="inline-block size-[0.8em] translate-y-[0.06em] fill-current align-baseline">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>{' '}
          post.
        </h1>
        <p className="mt-4 max-w-[305px] text-[17px] text-pretty text-muted-foreground sm:max-w-md sm:text-lg sm:text-balance">
          Views, bookmarks, and a quiet signal for what’s a banger and what’s fake. Free for Chrome.
        </p>

        <Button asChild size="lg" className="mt-7 h-11 rounded-full px-6 text-[15px]">
          <a href={DOWNLOAD}>
            <Download /> Get Xray for Chrome
          </a>
        </Button>
        <p className="mt-3.5 text-xs text-muted-foreground/80">
          Free and open source. Works in Chrome, Edge, Brave and Arc.
        </p>

        <div className="mt-10 flex w-[calc(100%+1rem)] flex-col items-center sm:mt-14 sm:w-full">
          <SamplePost />
          <p className="mt-3 text-xs text-muted-foreground/80">A real post from X. Flip the switch to compare.</p>
        </div>

        {/* Phones: a numbered card, left-aligned. Desktop: one inline row. */}
        <div className="mt-10 w-[calc(100%+1rem)] max-w-[560px] text-left sm:mt-12 sm:w-auto sm:max-w-none">
          <p className="mb-2.5 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase sm:hidden">Install in a minute</p>
          <ol className="divide-y rounded-xl border text-[15px] sm:flex sm:flex-wrap sm:justify-center sm:gap-x-6 sm:gap-y-2 sm:divide-y-0 sm:rounded-none sm:border-0 sm:text-sm">
            {STEPS.map((step, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3 sm:gap-1 sm:p-0 sm:text-muted-foreground">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums sm:size-auto sm:bg-transparent sm:text-sm sm:font-medium sm:text-foreground">
                  {i + 1}<span className="hidden sm:inline">.</span>
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </main>

      <footer className="px-5 pb-6 text-center text-xs text-muted-foreground/70">Not affiliated with or endorsed by X Corp.</footer>
    </div>
  )
}
