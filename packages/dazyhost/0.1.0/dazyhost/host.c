/* dazyhost/host.c -- what dazy's program asks of the machine, on macOS and
 * Linux (on Windows: host_windows.c). See ../dazyhost.scaly.
 *
 * A count crosses as `unsigned long long`, an answer that may fail as
 * `long long` or `int`: the same widths on every system. */
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

int dazy_host_system(void)
{
#if defined(__APPLE__)
    return 1;
#elif defined(__linux__)
    return 2;
#else
    return 0;
#endif
}

/* the command run by /bin/sh, what it writes to its standard output read */
long long dazy_host_run(const char* command, unsigned char* out, unsigned long long room)
{
    FILE* stream = popen(command, "r");
    unsigned long long filled = 0;
    char rest[256];
    size_t got;
    if (stream == NULL)
        return -1;
    while (filled < room && (got = fread(out + filled, 1, (size_t)(room - filled), stream)) > 0)
        filled += got;
    /* (what does not fit is read and dropped: the command is to end) */
    while (fread(rest, 1, sizeof rest, stream) > 0)
        ;
    pclose(stream);
    return (long long)filled;
}

/* the path with every link followed */
int dazy_host_real(const char* path, unsigned char* out, unsigned long long room)
{
    char real[PATH_MAX];
    size_t length;
    if (realpath(path, real) == NULL)
        return -1;
    length = strlen(real);
    if (length == 0 || length + 1 > room)
        return -1;
    memcpy(out, real, length + 1);
    return (int)length;
}

/* rename(2) lays a file in the place of another, whole */
int dazy_host_replace(const char* from, const char* to)
{
    return rename(from, to) == 0 ? 0 : -1;
}

int dazy_host_private(const char* path)
{
    return chmod(path, 0600) == 0 ? 0 : -1;
}
