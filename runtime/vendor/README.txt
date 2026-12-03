Third-party files shipped to the public site only when the site uses them:

lottie_light.min.js   lottie-web 5.13 (MIT, Airbnb) — see LICENSE-lottie-web.md. Copied to dist/vendor only if a Lottie element exists.
gsap.min.js + ScrollTrigger.min.js
                      GSAP 3.15 — "Standard No Charge" licence: https://gsap.com/standard-license
                      Copied to dist/vendor only if an element uses the "Scroll scrub (GSAP)" animation.
                      NOTE: the licence forbids using GSAP inside tools that let people build visual animations without
                      code in a way that competes with Webflow. Portfolio Studio's editor UI does not use GSAP at all; it
                      is only loaded by the generated public site. Read the licence yourself before redistributing this project.
