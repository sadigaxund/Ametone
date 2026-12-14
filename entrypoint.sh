#!/bin/bash
set -e

# Use environment variables or defaults
PUID=${PUID:-568}
PGID=${PGID:-568}

echo "Starting with PUID: $PUID and PGID: $PGID"

# Never as root: the server runs plugin code and ffmpeg on files from the internet; a container that is broken into
# must not hold root as well.
if [ "$PUID" = "0" ] || [ "$PGID" = "0" ]; then
    echo "ERROR: PUID and PGID must not be 0 (root). Set them to the owner of your music folder (id -u, id -g)."
    exit 1
fi

# Create group if it doesn't exist
if ! getent group $PGID > /dev/null 2>&1; then
    groupadd -g $PGID apps
fi

# Get group name for this GID
GROUP_NAME=$(getent group $PGID | cut -d: -f1)

# Create user if it doesn't exist
if ! getent passwd $PUID > /dev/null 2>&1; then
    useradd -u $PUID -g $PGID -m -s /bin/bash apps
fi

# /app (the code and the built page) stays root's: the server only reads it, so it cannot change its own code.

# Working cache + metadata.db. Unlike the media library this is disposable
# (the DB rebuilds from the sidecars), so we ensure it's writable by the app
# user even when mounted as a volume.
CACHE_DIRECTORY=${CACHE_DIRECTORY:-/cache}
mkdir -p "$CACHE_DIRECTORY" 2>/dev/null || true
chown -R $PUID:$PGID "$CACHE_DIRECTORY" 2>/dev/null || \
    echo "WARNING: could not chown cache dir $CACHE_DIRECTORY (continuing)"
export CACHE_DIRECTORY

# Validate save directory permissions if configured
if [ -n "$SAVE_DIRECTORY" ]; then
    if [ -d "$SAVE_DIRECTORY" ]; then
        # A fresh Docker volume is created owned by root. An EMPTY folder holds no one's music, so it is handed to the
        # app user; a folder with files in it (a real library) is never chowned.
        if ! gosu $PUID:$PGID test -w "$SAVE_DIRECTORY" && [ -z "$(ls -A "$SAVE_DIRECTORY" 2>/dev/null)" ]; then
            chown $PUID:$PGID "$SAVE_DIRECTORY" 2>/dev/null && echo "Save directory was empty and not writable: given to $PUID:$PGID"
        fi
        # Test write permission as the target user
        if ! gosu $PUID:$PGID test -w "$SAVE_DIRECTORY"; then
            echo ""
            echo "================================================================"
            echo "WARNING: SAVE_DIRECTORY ($SAVE_DIRECTORY) is not writable"
            echo "         by user $PUID:$PGID"
            echo ""
            echo "  Fix: Set PUID/PGID to match the volume owner, e.g.:"
            echo "    docker run -e PUID=\$(id -u) -e PGID=\$(id -g) ..."
            echo ""
            echo "  Or fix permissions on the host:"
            echo "    chown $PUID:$PGID $SAVE_DIRECTORY"
            echo "================================================================"
            echo ""
            echo "Falling back to browser download mode."
            unset SAVE_DIRECTORY
        else
            echo "Save directory OK: $SAVE_DIRECTORY (writable by $PUID:$PGID)"
        fi
    else
        echo "Save directory does not exist, will be created: $SAVE_DIRECTORY"
        # Try to create it as the target user
        gosu $PUID:$PGID mkdir -p "$SAVE_DIRECTORY" 2>/dev/null || {
            echo "WARNING: Cannot create $SAVE_DIRECTORY as $PUID:$PGID. Falling back to browser download mode."
            unset SAVE_DIRECTORY
        }
    fi
fi

# Source plugins (AMETONE_PLUGINS) are installed by Ametone itself, into /cache/plugins, in the background; newer
# releases are only looked up (Update in Settings installs one). YTDLP_AUTO_UPDATE=0 (the setting from before plugins)
# still turns that lookup off.
if [ "${YTDLP_AUTO_UPDATE:-1}" = "0" ]; then
    export AMETONE_NO_PLUGIN_UPDATE=1
fi

# Switch to the non-root user and execute the command
exec gosu $PUID:$PGID "$@"
