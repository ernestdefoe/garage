import app from 'flarum/forum/app';
import Icon from 'flarum/common/components/Icon';
import extractText from 'flarum/common/utils/extractText';
import type Mithril from 'mithril';
import type { GaragePhoto } from '../../common/models';
import { t } from '../util';
import { arrowStep, swipeStep } from '../../common/kit/rtl';

let holder: HTMLElement | null = null;

/** Full-screen photos: arrows, Escape, swipe, and a count. Mounted on its own, outside the page. */
export function openLightbox(photos: GaragePhoto[] | null | undefined, index = 0, caption = '') {
  if (!photos?.length) return;
  const opener = document.activeElement as HTMLElement | null;
  holder ??= document.body.appendChild(document.createElement('div'));
  const close = () => {
    m.mount(holder!, null);
    document.documentElement.classList.remove('GarageLightbox-open');
    opener?.focus?.();
  };
  document.documentElement.classList.add('GarageLightbox-open');
  m.mount(holder, { view: () => <Lightbox photos={photos} index={index} caption={caption} onclose={close} /> });
}

interface LightboxAttrs {
  photos: GaragePhoto[];
  index: number;
  caption: string;
  onclose: () => void;
}

class Lightbox {
  index!: number;
  keys!: (e: KeyboardEvent) => void;
  start!: number | null | undefined;

  oninit(vnode: Mithril.Vnode<LightboxAttrs, this>) {
    this.index = vnode.attrs.index;
    this.keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') vnode.attrs.onclose();
      // ArrowLeft is "next" on a right-to-left forum, where the next button sits on the left.
      const step = arrowStep(e.key);
      if (step) this.go(vnode.attrs, step);
    };
    window.addEventListener('keydown', this.keys);
  }

  oncreate(vnode: Mithril.VnodeDOM<LightboxAttrs, this>) {
    vnode.dom.querySelector<HTMLElement>('.GarageLightbox-close')?.focus();
  }

  onremove() {
    window.removeEventListener('keydown', this.keys);
  }

  go(attrs: LightboxAttrs, step: number) {
    const count = attrs.photos.length;
    this.index = (this.index + step + count) % count;
    m.redraw();
  }

  view(vnode: Mithril.Vnode<LightboxAttrs, this>) {
    const { photos, caption, onclose } = vnode.attrs;
    const photo = photos[this.index];
    const many = photos.length > 1;

    return (
      <div
        className="GarageLightbox"
        role="dialog"
        aria-modal="true"
        aria-label={caption || extractText(t('build.gallery'))}
        onclick={(e: MouseEvent) => {
          if (e.target === e.currentTarget) onclose();
        }}
        onpointerdown={(e: PointerEvent) => (this.start = e.clientX)}
        onpointerup={(e: PointerEvent) => {
          const moved = e.clientX - (this.start ?? e.clientX);
          if (many && Math.abs(moved) > 50) this.go(vnode.attrs, swipeStep(moved));
          this.start = null;
        }}
      >
        {/* Keyed on its own: a new photo is a new image, never the old one until it loads. */}
        {[<img className="GarageLightbox-image" src={photo.url} alt="" key={photo.url} />]}
        <button type="button" className="GarageLightbox-close" aria-label={extractText(t('lightbox.close'))} onclick={onclose}>
          <Icon name="fas fa-xmark" />
        </button>
        {many ? (
          <>
            <button
              type="button"
              className="GarageLightbox-prev"
              aria-label={extractText(t('lightbox.previous'))}
              onclick={() => this.go(vnode.attrs, -1)}
            >
              <Icon name="fas fa-chevron-left" />
            </button>
            <button
              type="button"
              className="GarageLightbox-next"
              aria-label={extractText(t('lightbox.next'))}
              onclick={() => this.go(vnode.attrs, 1)}
            >
              <Icon name="fas fa-chevron-right" />
            </button>
          </>
        ) : null}
        <div className="GarageLightbox-caption">
          {caption ? <span>{caption}</span> : null}
          {many ? <span>{t('lightbox.count', { index: this.index + 1, count: photos.length })}</span> : null}
        </div>
      </div>
    );
  }
}

/**
 * Photos that open full screen: a grid, or the build's cover (limit 1, `cover`).
 * Every photo is a link, the ones past the limit hidden, so the viewer pages
 * through them all. With FoF PhotoSwipe on, its viewer takes these links, as it
 * does a post's images; otherwise Garage's own does.
 */
interface PhotoGridAttrs {
  photos: GaragePhoto[] | null | undefined;
  caption?: string;
  limit?: number;
  cover?: boolean;
}

export class PhotoGrid {
  view(vnode: Mithril.Vnode<PhotoGridAttrs, this>) {
    const { photos, caption, limit, cover } = vnode.attrs;
    if (!photos?.length) return null;
    const shown = Math.min(limit || photos.length, photos.length);
    const hidden = photos.length - shown;
    const className = cover ? 'GarageBuildHero-cover' : 'GaragePhotos GaragePhotos--n' + Math.min(shown, 5);

    return (
      <div className={'GarageGallery ' + className}>
        {photos.map((photo: GaragePhoto, i: number) => (
          <a
            href={photo.url}
            className={cover ? undefined : 'GaragePhotos-item'}
            hidden={i >= shown}
            data-pswp=""
            data-pswp-width={photo.w || undefined}
            data-pswp-height={photo.h || undefined}
            onclick={(e: MouseEvent) => {
              if (photoswipe || e.ctrlKey || e.metaKey || e.shiftKey) return;
              e.preventDefault();
              openLightbox(photos, i, caption);
            }}
            aria-label={extractText(t('lightbox.open', { index: i + 1 }))}
          >
            {i < shown ? (
              <img
                src={cover ? photo.url : photo.small}
                alt=""
                loading={cover ? undefined : 'lazy'}
                decoding="async"
                width={photo.w || undefined}
                height={photo.h || undefined}
              />
            ) : null}
            {hidden && !cover && i === shown - 1 ? <span className="GaragePhotos-more">+{hidden}</span> : null}
          </a>
        ))}
      </div>
    );
  }
}

/** The image links Flarum's formatter makes: FoF PhotoSwipe's around an image, and FoF Upload's image preview. */
const IMAGE_LINKS = 'a[data-pswp], a.FoFUpload--Upl-Image-Preview-Link';

/**
 * A story or update written in Scribe, as the formatter rendered it. Its images
 * open in a viewer like the photos above, never by leaving the page or in a new
 * tab (FoF Upload's preview link has `target="_blank"`).
 */
export class RichHtml {
  view(vnode: Mithril.Vnode<{ html: string }, this>) {
    return (
      <div
        className="Post-body GarageRichText"
        onclick={(e: MouseEvent) => {
          const link = (e.target as Element).closest?.<HTMLAnchorElement>(IMAGE_LINKS);
          if (photoswipe || !link || e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          const links = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLAnchorElement>(IMAGE_LINKS));
          openLightbox(
            links.map((a) => ({ url: a.href, small: a.href, w: null, h: null })),
            links.indexOf(link)
          );
        }}
      >
        {m.trust(vnode.attrs.html)}
      </div>
    );
  }
}

// Read when this chunk loads: by then every enabled extension has booted.
type PhotoSwipeGallery = new (component: unknown, selector: string) => { extend(app: unknown, extension: unknown): void };
const photoswipe = (flarum.extensions['fof-photoswipe'] as { Gallery?: PhotoSwipeGallery } | undefined)?.Gallery;
if (photoswipe) {
  new photoswipe(PhotoGrid, '.GarageGallery').extend(app, { name: 'ernestdefoe-garage', exports: {} });
  new photoswipe(RichHtml, '.GarageRichText').extend(app, { name: 'ernestdefoe-garage', exports: {} });
}
