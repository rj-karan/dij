# DeepFake Shield

DeepFake Shield is a web app for checking whether an image or video looks AI-generated. Upload a file in the browser and the app returns a score and a verdict. The dashboard and history show results from the current server session. Restarting the server clears that history.

## Quick start

Install Node.js 20 or newer, Python 3.12, and FFmpeg. Make sure both `ffmpeg` and `ffprobe` are on your PATH. The commands below use a Unix-style shell.

```sh
git clone https://github.com/rj-karan/dij.git
cd dij
npm ci --prefix server
npm ci --prefix client
python3.12 -m venv .venv
.venv/bin/python -m pip install -r detector/requirements.txt
```

Download the [checkpoint ZIP](https://github.com/rj-karan/dij/releases/download/colab-checkpoints-v1/DeepFakeShield_Colab_Checkpoints_2026-12-11.zip)
and [example media ZIP](https://github.com/rj-karan/dij/releases/download/colab-checkpoints-v1/DeepFakeShield_AI_Examples.zip)
from the [GitHub release](https://github.com/rj-karan/dij/releases/tag/colab-checkpoints-v1).
Extract the checkpoint ZIP from the repository root. Replace `/path/to/` with the download location.

```sh
mkdir -p detector/models
unzip /path/to/DeepFakeShield_Colab_Checkpoints_2026-12-11.zip -d detector/models
```

The extracted checkpoint directories are `detector/models/models/image` and `detector/models/models/video`.
Each contains the model weights, processing settings, calibration, and an evaluation report.

In the first terminal, start the Python detector from the repository root.

```sh
IMAGE_MODEL="$PWD/detector/models/models/image" \
VIDEO_MODEL="$PWD/detector/models/models/video" \
PORT=8001 .venv/bin/python detector/app.py
```

Start the API in a second terminal and the frontend in a third.

```sh
npm run server
```

```sh
npm run client
```

Open the URL Vite prints. Extract the example ZIP separately, then upload a file on the Image Analysis or Video Analysis page. Its included `scores.csv` records the measured score for each example. All three images displayed 100.00% AI. The three videos displayed 99.05%, 97.93%, and 97.64%. These files were selected for high scores. Use them to check that the app is wired up and use the held-out results below to judge performance on the test sets.

The detector can run on CPU. It automatically uses CUDA when available. If the checkpoint paths are omitted, it downloads the original OpenFake weights for images and uses sampled image frames for video.

## What we did

1. Opened the project notebook in Google Colab and connected to a free NVIDIA T4 GPU.
2. Trained the classification heads of two existing models. OpenFake SwinV2 analyzes images, and VideoMAE analyzes short clips sampled from a video.
3. Used separate data for training, validation, score calibration, and testing. We kept the named AI generators below out of fine-tuning.
4. Exported the models and reports. We also verified that a local CPU run could analyze an image and a video through the Express API using the saved weights.

| Detector | Held-out accuracy | Test samples |
| --- | ---: | --- |
| Image | 100.00% (160 of 160) | [So-Fake-Set](https://huggingface.co/datasets/saberzl/So-Fake-Set), with SD 3.5 Face and StyleGAN2 held out |
| Video | 76.56% (98 of 128) | [ComGenVid](https://huggingface.co/datasets/OmerXYZ/comgenvid), with Sora held out and MSVD clips as real examples |

Accuracy counts scores of 50% and above as AI-generated. The app also uses a middle range for inconclusive verdicts. These results apply to the listed test sets. The starting image model already had perfect validation AUROC in this run, so the gain from image fine-tuning remains unmeasured.

## Host the app

Vercel can build the frontend using the `client` project directory, `npm run build`, and the `dist` output folder. Run the Express API and Python detector on a separate host with FFmpeg and the checkpoint files. Set `DETECTOR_URL` in the Node process to the Python service URL if they run on separate hosts. The frontend currently sends requests to same-origin `/api` routes. Configure a reverse proxy to the Express API, or add a production API URL for the frontend so larger uploads can go directly to the backend. The built-in Vite proxy is used during local development.

## Train again or reuse the files

Upload `detector/AI_Media_Detector_Colab.ipynb` to Colab and choose a GPU runtime. The notebook supports training with your own labeled media manifests. The checkpoint ZIP also includes the public benchmark preparation script and the manifests used for this run.

The fine-tuned checkpoints are adaptations of [OpenFake SwinV2](https://huggingface.co/bendavidsteel/openfake-swinv2-base) from the OpenFake authors at Complex Data Lab and [VideoMAE Kinetics](https://huggingface.co/MCG-NJU/videomae-base-finetuned-kinetics) from the Multimedia Computing Group at Nanjing University. The model weights are under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The example ZIP includes separate source and license attributions for the images and videos.
