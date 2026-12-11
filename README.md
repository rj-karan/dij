# DeepFake Shield

DeepFake Shield lets you upload an image or video and see how strongly the detector thinks it was AI-generated. The website also shows recent checks and a dashboard. You can run the entire app on your computer. For an online demo, you can host the website on Vercel and run the detector and API on a separate server.

- [One-command CachyOS setup](#one-command-cachyos-setup)
- [Run it on your computer](#run-it-on-your-computer)
- [Test it with example files](#test-it-with-example-files)
- [Host the website on Vercel](#host-the-website-on-vercel)
- [Troubleshooting](#troubleshooting)
- [What we trained and tested](#what-we-trained-and-tested)

## Screenshots

The dashboard below shows two uploads from the bundled demo files. Model Information shows the evaluation for the released checkpoints.

![DeepFake Shield dashboard with analysis counts, a seven-day chart, and recent uploads](docs/screenshots/dashboard.webp)

![Model Information showing training split sizes and held-out metrics for the image and video detectors](docs/screenshots/model-information.webp)

## How the pieces fit together

| Part | What it does | Where it runs locally |
| --- | --- | --- |
| Website (`client/`) | Shows the upload pages, dashboard, and history | Vite, usually at [localhost:5173](http://localhost:5173) |
| API (`server/`) | Receives the upload, passes it to the detector, and records the result | Express at `127.0.0.1:8000` |
| Detector (`detector/`) | Opens the image or video, runs the saved model, and returns a score | Python at `127.0.0.1:8001` |

When you upload a file, the request goes **browser → Vite → Express API → Python detector**. The result comes back along the same route. The Vite development server already forwards requests beginning with `/api` to port 8000. Express already knows to contact Python on port 8001. The browser only needs the address that Vite prints.

## One-command CachyOS setup

Open a normal terminal in your CachyOS desktop session. If you need Git, install it with `sudo pacman -S --needed git`. Then run:

```sh
git clone https://github.com/rj-karan/dij.git
cd dij
./cachyos.sh up
```

The script installs missing system tools through Pacman, installs the app dependencies into the checkout, and downloads both GitHub release ZIPs. It verifies their SHA-256 checksums before extracting them. The checkpoint ZIP is about **693 MB (661 MiB)**, and the example ZIP is about **8.8 MB**. The detector runs on CPU with the saved checkpoints. Keep several GB of free disk space for the downloads, unpacked weights, and dependencies.

The app runs in the background through your systemd user session. When the script finishes, open [http://127.0.0.1:5173](http://127.0.0.1:5173/). The smoke test uploads an image and a video through the local website’s API and checks both calibrated model responses. You can see the two uploads in **Analysis History**.

| Command | What it does |
| --- | --- |
| `./cachyos.sh install` | Install dependencies and download the release files. |
| `./cachyos.sh start` | Start the installed app. |
| `./cachyos.sh test` | Run the image and video smoke test again. |
| `./cachyos.sh status` | Show which services are running. |
| `./cachyos.sh logs` | Follow the logs. Press Ctrl+C to exit the log viewer. |
| `./cachyos.sh stop` | Stop the app. |

To upload an example yourself, choose **Image Analysis** and select `detector/models/cachyos-colab-v1/examples/images/so-fake-7.jpg`. For video, choose **Video Analysis** and select `detector/models/cachyos-colab-v1/examples/videos/genstate-ai-5a7d016de2.mp4`. Click the Analyze button after selecting the file.

## Run it on your computer

### 1. Install the tools

Install [Git](https://git-scm.com/install/), [Node.js](https://nodejs.org/en/download) 20 or later with npm, [Python 3.12](https://www.python.org/downloads/), and [FFmpeg](https://ffmpeg.org/download.html). FFmpeg provides both `ffmpeg` and `ffprobe`. The commands below use a Bash-style shell on Linux, macOS, or Windows Subsystem for Linux (WSL). On Windows, install the tools in WSL and run all the commands there.

Open a terminal and check the installation. Each command should print a version.

```sh
git --version
node --version
npm --version
python3.12 --version
ffmpeg -version
ffprobe -version
```

### 2. Download the code and install its packages

```sh
git clone https://github.com/rj-karan/dij.git
cd dij
npm ci --prefix server
npm ci --prefix client
python3.12 -m venv .venv
.venv/bin/python -m pip install -r detector/requirements.txt
```

The `dij` folder is the project root. In later steps, start each command from that folder. The `.venv` folder keeps the app’s Python packages separate from your system Python. The PyTorch install can take several minutes.

### 3. Download and unpack the models

Download both files from the [GitHub release](https://github.com/rj-karan/dij/releases/tag/colab-checkpoints-v1).

| Download | What to do with it |
| --- | --- |
| [Checkpoint ZIP](https://github.com/rj-karan/dij/releases/download/colab-checkpoints-v1/DeepFakeShield_Colab_Checkpoints_2026-12-11.zip) | Extract it into `detector/models`. It is about 693 MB (661 MiB) and contains the weights the Python detector needs. |
| [Example media ZIP](https://github.com/rj-karan/dij/releases/download/colab-checkpoints-v1/DeepFakeShield_AI_Examples.zip) | Extract it anywhere you can browse to when choosing a file to upload. |

If you saved both ZIPs in your Downloads folder, run these commands from `dij`. If they are elsewhere, use the file paths shown in your file manager. In WSL, your Windows downloads are typically under `/mnt/c/Users/<your-Windows-user>/Downloads`.

```sh
mkdir -p detector/models
unzip "$HOME/Downloads/DeepFakeShield_Colab_Checkpoints_2026-12-11.zip" -d detector/models
unzip "$HOME/Downloads/DeepFakeShield_AI_Examples.zip" -d "$HOME/Downloads/DeepFakeShield-examples"
```

The checkpoint ZIP already contains a folder named `models`. After extraction, these two paths should exist. Each directory also contains calibration and evaluation files.

```text
detector/models/models/image/model.safetensors
detector/models/models/video/model.safetensors
```

### 4. Start the three parts

Open three terminal tabs and go to the `dij` folder in each. Keep all three tabs running while you use the site.

**Terminal 1 — Python detector**

```sh
IMAGE_MODEL="$PWD/detector/models/models/image" \
VIDEO_MODEL="$PWD/detector/models/models/video" \
PORT=8001 .venv/bin/python detector/app.py
```

**Terminal 2 — Express API**

```sh
npm run server
```

**Terminal 3 — Website**

```sh
npm run client
```

Click the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). If Vite uses a different port, use the URL it prints. The detector can run on CPU and uses CUDA automatically when it is available to PyTorch. The first upload takes longer because it loads the models into memory. Press **Ctrl+C** in each terminal when you are finished.

## Test it with example files

1. Open **Image Analysis** and upload a JPG from the example ZIP’s `images` folder.
2. Open **Video Analysis** and upload an MP4 from the `videos` folder. Look for **Temporal video model** on the result.
3. Open **Analysis History**. You should see both uploads. History lives in the running Express process and resets when that process restarts.

The three bundled images displayed **100.00% AI**. The three videos displayed **99.05%**, **97.93%**, and **97.64%**. The example ZIP includes `scores.csv` and source credits. These are selected examples for checking the setup. The [held-out results](#what-we-trained-and-tested) show performance on the evaluation sets.

## Explore the workspace

- **Dashboard** shows this session’s analysis counts, verdict breakdown, recent uploads, and activity over the last seven days (UTC).
- **Forensic Reports** lets you select a completed analysis and export its score, verdict, detector method, and available clip scores as JSON.
- **Explainable AI** explains how the verdict thresholds work and shows the recorded scores for an analysis. Use these details to interpret the model output.
- **Model Information** shows the release model versions, dataset sizes, selected epochs, held-out metrics, and results by test source. It links to the original evaluation files in the checkpoint release.
- **Settings** lets you choose a light or dark theme for this browser.

## Host the website on Vercel

Finish the local walkthrough before hosting. The online setup needs two things.

| What visitors use | Where to put it |
| --- | --- |
| The website | A Vercel project that builds the `client` folder |
| The Express API, Python detector, and model files | A separate Linux server or VM with a public HTTPS address for the API |

In this setup the browser talks to the Vercel site, Vercel forwards `/api` requests to your server, and Express calls Python on the same server. Your laptop’s `localhost` addresses only work on your laptop. Vercel needs an HTTPS address it can reach. The repo currently provides the code and downloads. You supply the hosting accounts, backend server, and domain.

### 1. Get the backend working on the server

1. On the Linux server, repeat the tool installation, clone, package installation, and checkpoint extraction from the local walkthrough. You can skip launching the Vite website on this server.
2. From the project root, install and run Gunicorn to serve the Python detector. This example uses one worker for a small demo so it loads one copy of the models. Start Express with `npm run server` in a separate terminal. Both services listen on loopback, which means only software on that server can reach them directly.

```sh
.venv/bin/python -m pip install gunicorn
IMAGE_MODEL="$PWD/detector/models/models/image" \
VIDEO_MODEL="$PWD/detector/models/models/video" \
.venv/bin/gunicorn --chdir detector --workers 1 --timeout 180 --bind 127.0.0.1:8001 app:app
```

3. Run `curl http://127.0.0.1:8001/health` and `curl http://127.0.0.1:8000/api/stats` on the server. Each should return JSON. If Python is on a different machine, start Express with `DETECTOR_URL=https://your-detector-host`. This setting belongs to Express. Express adds `/api/analyze` itself.
4. Give Express an HTTPS address through a reverse proxy. A reverse proxy accepts web requests on your domain and sends them to an internal service. For example, point a DNS record for your API subdomain at the VM, allow ports 80 and 443, and install Caddy using the host’s service setup. Add the following to its Caddyfile, replacing `api.example.com` with your real hostname. Validate and reload Caddy after editing. Keep the Node and Python processes running with your server’s service manager once the checks pass.

```caddy
api.example.com {
    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }
    handle {
        respond "Not found" 404
    }
}
```

From your laptop, open `https://api.example.com/api/stats` using your actual domain. Continue when it returns JSON over HTTPS. The API currently has shared, in-memory history and no user accounts. Keep the setup for a controlled demo until you add access controls and per-user history for a public service.

[Flask’s Gunicorn guide](https://flask.palletsprojects.com/en/stable/deploying/gunicorn/) · [Caddy’s reverse proxy guide](https://caddyserver.com/docs/quick-starts/reverse-proxy)

### 2. Connect the Vercel frontend

1. In Vercel, create a project by importing **rj-karan/dij** from GitHub. Use a fork or another repository you can edit if you need your own deployment configuration.
2. Enter these build settings.

   | Vercel setting | Value |
   | --- | --- |
   | Root Directory | `client` |
   | Framework Preset | Vite |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |

3. In the repository you imported, create `client/vercel.json` with the following contents. Replace `api.example.com` with the HTTPS host that returned JSON in the previous step. Keep the `/api/` part on both sides because Express expects it.

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://api.example.com/api/:path*"
    }
  ]
}
```

4. Commit that file and deploy. Vercel gives you a `.vercel.app` address. Open it, test one bundled image and one bundled video, then check **Analysis History**. You can also open `https://YOUR-PROJECT.vercel.app/api/stats` and check that Vercel forwards it to the API.

These steps use a Vercel rewrite, which forwards the request without changing the website’s address in the browser. Vercel gives external rewrites up to 120 seconds. Start with small uploads for the demo. For large files or longer processing, plan a direct HTTPS upload to your backend or an object storage upload with a status endpoint.

[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel rewrites](https://vercel.com/docs/routing/rewrites) · [Vercel limits](https://vercel.com/docs/limits)

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The local website does not open | Leave the Vite terminal running and open the exact URL it displays. |
| The website opens but uploads fail | Open [the local API stats endpoint](http://127.0.0.1:8000/api/stats) and [the detector health endpoint](http://127.0.0.1:8001/health). If either fails, check that terminal for errors. |
| Health says `models_loaded: false` | That is expected before the first upload. Send a small example, then check health again. |
| The detector says models are unavailable | Check the Python log and the two checkpoint folder paths. Set the variables again when restarting the detector. Both folders should contain `model.safetensors` and `calibration.json`. |
| A video shows **Sampled-frame model** | Start the detector with `VIDEO_MODEL` set. Without it, the app uses the image model on sampled frames. |
| Python cannot decode a video | Check that `ffmpeg -version` and `ffprobe -version` work in the same terminal. Try a bundled MP4 to check the setup. |
| A port is already in use | Stop the previous instance of the app and start it again. The local setup expects Express on port 8000 and Python on 8001. |
| The Vercel site opens but `/api/stats` fails | Check the backend HTTPS URL directly, then check the rewrite, its `/api/` path, and whether the latest deployment includes `client/vercel.json`. |

## What we trained and tested

1. We ran the project notebook on a free NVIDIA T4 GPU in Google Colab.
2. We fine-tuned the classification heads, which are the parts that turn each model’s features into a real-or-AI score. OpenFake SwinV2 handles images. VideoMAE handles short clips sampled from each video.
3. We used separate examples for training, validation, score calibration, and testing. The generators named in the table were reserved for the final test in this fine-tuning run.
4. We saved the models, calibration settings, reports, and data manifests. We also verified a local CPU run through the Express API with both saved models.

| Detector | Held-out accuracy | Test samples |
| --- | ---: | --- |
| Image | **100.00%** (160 of 160) | [So-Fake-Set](https://huggingface.co/datasets/saberzl/So-Fake-Set), with SD 3.5 Face and StyleGAN2 held out |
| Video | **76.56%** (98 of 128) | [ComGenVid](https://huggingface.co/datasets/OmerXYZ/comgenvid), with Sora held out and MSVD clips as real examples |

For the table, a calibrated score of at least 50% counts as an AI prediction. In the app, scores in the middle range get an **Inconclusive** verdict. The results apply to these specific test sets. The starting image model also had perfect validation AUROC, so the gain from image fine-tuning remains unmeasured.

### Train again or reuse the files

Upload [the project notebook](detector/AI_Media_Detector_Colab.ipynb) to Colab and choose a GPU runtime. The notebook supports training on your own labeled media manifests. The checkpoint ZIP also includes the public benchmark preparation script and the manifests used for this run. You only need the saved checkpoints to use the app.

The fine-tuned checkpoints are adaptations of [OpenFake SwinV2](https://huggingface.co/bendavidsteel/openfake-swinv2-base) from the OpenFake authors at Complex Data Lab and [VideoMAE Kinetics](https://huggingface.co/MCG-NJU/videomae-base-finetuned-kinetics) from the Multimedia Computing Group at Nanjing University. The weights are under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The example ZIP includes separate source and license credits.
