# Перший кадр для Android: див. «Заставка» у README.
define config.end_splash_transition = Dissolve(0.9)

screen studio(still=False):
    add gui.main_menu_background
    add "menu_shade"
    if still:
        add Solid("#000", xysize=(4, 4))
    else:
        add "sparks" alpha 0.42
    add "gui/title/gcdev.png" pos (360, 515) anchor (0.5, 0.5) xysize (515, 515)

label splashscreen:
    show screen studio
    $ renpy.pause(3.0)
    hide screen studio
    return
