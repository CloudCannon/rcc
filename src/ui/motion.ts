// Only transform and opacity: those keep running while creating editors blocks
// the main thread.

export function prefersReducedMotion(): boolean {
	return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function stopMotion(el: HTMLElement): void {
	for (const animation of el.getAnimations()) {
		if (!(animation instanceof CSSTransition)) animation.cancel();
	}
}

/** Animate an element, replacing its running animation. Null with reduced motion. */
export function animate(
	el: HTMLElement,
	keyframes: Keyframe[],
	options: KeyframeAnimationOptions,
): Animation | null {
	stopMotion(el);
	return prefersReducedMotion() ? null : el.animate(keyframes, options);
}
