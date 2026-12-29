# Notices

The [MIT licence](LICENSE) covers the code and text of this project. The material below comes from other sources and keeps its own terms.

## 3D body

human-muscle-rig © 2026 Robin Neubauer, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science, licensed under CC Attribution 4.0 International.

- Source: [github.com/robin38n/human-muscle-rig](https://github.com/robin38n/human-muscle-rig), version 1.1.1
- Used in: `public/body/male.glb`, `src/body3d/male.json`, the pictures in `public/stills/`, and the pictures of the app in `docs/images/`
- Changes: animations and the embedded picture removed, bone weights stored in 8 bits, metadata cut down to what the app needs, own colours, movements and equipment

The part of `src/body3d` that reads its joint definitions is based on the project's program code, which has an MIT licence. The full text is in [public/body/NOTICE.txt](public/body/NOTICE.txt).

## Photos

The photos in `public/photos/` come from [Wikimedia Commons](https://commons.wikimedia.org). Each was made smaller and saved as WebP. Two also appear in the pictures of the app in `docs/images/`.

| File | Photo | Author | Licence |
| --- | --- | --- | --- |
| `push-up.webp` | [A person performs push-ups on a pink exercise mat](https://commons.wikimedia.org/wiki/File:A_person_performs_push-ups_on_a_pink_exercise_mat.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `hands-raised-push-up.webp` | [Girl doing push-ups on a rock](https://commons.wikimedia.org/wiki/File:Girl_doing_push-ups_on_a_rock.jpg) | PTPioneer | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `lunge.webp` | [Girl doing lunges](https://commons.wikimedia.org/wiki/File:Girl_doing_lunges.jpg) | PTPioneer | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `plank.webp` | [Girl exercising doing a plank](https://commons.wikimedia.org/wiki/File:Girl_exercising_doing_a_plank.jpg) | Tyler Read | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `crunch.webp` | [Abdominal Exercise](https://commons.wikimedia.org/wiki/File:Abdominal_Exercise.jpg) | Tyler Read | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `pull-up.webp` | [Pull-ups exercise from back](https://commons.wikimedia.org/wiki/File:Pull-ups_exercise_from_back.jpg) | PTPioneer | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `dumbbell-shoulder-press.webp` | [Girl exercising doing dumbbell military press](https://commons.wikimedia.org/wiki/File:Girl_exercising_doing_dumbbell_military_press.jpg) | PTPioneer | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `biceps-curl.webp` | [Woman standing in front of a dumbbell rack doing bicep curls](https://commons.wikimedia.org/wiki/File:Woman_standing_in_front_of_a_dumbbell_rack_doing_bicep_curls.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `back-squat.webp` | [Young blonde woman working out in the gym](https://commons.wikimedia.org/wiki/File:Young_blonde_woman_working_out_in_the_gym.jpg) | Nenad Stojkovic | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `barbell-bench-press.webp` | [Bench press](https://commons.wikimedia.org/wiki/File:Bench_press.webp) | Wikideas1 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `overhead-press.webp` | [Attractive sporty woman doing overhead press in gym with barbell](https://commons.wikimedia.org/wiki/File:Attractive_sporty_woman_doing_overhead_press_in_gym_with_barbell.jpg) | Nenad Stojkovic | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `deadlift.webp` | [Fit young man doing deadlift exercise in gym](https://commons.wikimedia.org/wiki/File:Fit_young_man_doing_deadlift_exercise_in_gym.jpg) | Nenad Stojkovic | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

## Font

[Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, under the [SIL Open Font License 1.1](https://openfontlicense.org/). The full text is in [public/fonts/OFL.txt](public/fonts/OFL.txt).

## Libraries

The libraries are not copied into this repository. `npm ci` downloads them, and `npm run build` writes the licences of those that end up in the site to `dist/licenses.md`.
