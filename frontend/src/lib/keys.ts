/** The keys of a duel: one hand of each player, by place on the keyboard and not by letter. */
export const LEFT = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF']
export const RIGHT = ['KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon']
export const letter = (code: string) => (code === 'Semicolon' ? ';' : code.slice(3))
