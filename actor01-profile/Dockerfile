FROM apify/actor-python:3.12

ENV PYTHONUNBUFFERED=1

# Copy dependency list first to maximize Docker layer caching
COPY requirements.txt ./

RUN echo "Python version:" \
    && python --version \
    && echo "Pip version:" \
    && pip --version \
    && echo "Installing dependencies:" \
    && pip install --no-cache-dir -r requirements.txt \
    && echo "Installed packages:" \
    && pip freeze

# Copy Actor source code and offline fixtures
COPY . ./

# Compile Python bytecode ahead of time for faster startup
RUN python3 -m compileall -q src/

# Run as non-root user provided by apify/actor-python base image if available, else default
CMD ["python3", "-m", "src"]
