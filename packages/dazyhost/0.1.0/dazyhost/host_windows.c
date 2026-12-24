/* dazyhost/host_windows.c -- what dazy's program asks of the machine, on
 * Windows (elsewhere: host.c). See ../dazyhost.scaly.
 *
 * The few things of the C library and of the system that are called are
 * declared here, each as its header declares it: the file then needs no
 * header of the system to be compiled, and a compiler of another machine
 * can read it. A path is UTF-8 -- the program carries the manifest that
 * makes it so (the Scaly tool's) -- and is said with `/` between its
 * names, which the system takes as it takes `\`. */
#ifdef _WIN32

typedef struct _iobuf FILE;
FILE* __cdecl _popen(const char* command, const char* mode);
int __cdecl _pclose(FILE* stream);
unsigned long long __cdecl fread(void* buffer, unsigned long long size, unsigned long long count, FILE* stream);
char* __cdecl _fullpath(char* absolute, const char* relative, unsigned long long room);
unsigned long long __cdecl strlen(const char* text);
void* __cdecl memcpy(void* to, const void* from, unsigned long long count);
__declspec(dllimport) unsigned long __stdcall GetFileAttributesA(const char* path);
__declspec(dllimport) unsigned long __stdcall GetLongPathNameA(const char* path, char* out, unsigned long room);
__declspec(dllimport) int __stdcall MoveFileExA(const char* from, const char* to, unsigned long flags);

int dazy_host_system(void)
{
    return 3;
}

/* the command run by cmd.exe, what it writes to its standard output read
 * (as bytes: a line end stays what the command wrote) */
long long dazy_host_run(const char* command, unsigned char* out, unsigned long long room)
{
    FILE* stream = _popen(command, "rb");
    unsigned long long filled = 0;
    unsigned long long got;
    char rest[256];
    if (stream == 0)
        return -1;
    while (filled < room && (got = fread(out + filled, 1, room - filled, stream)) > 0)
        filled += got;
    while (fread(rest, 1, sizeof rest, stream) > 0)
        ;
    _pclose(stream);
    return (long long)filled;
}

/* the path from the drive on, for a file or a directory that is there;
 * no name ends it but where it is a drive's own ("C:/") */
int dazy_host_real(const char* path, unsigned char* out, unsigned long long room)
{
    char given[1040];
    char full[1040];
    unsigned long long length;
    unsigned long long i;
    unsigned long said;
    if (_fullpath(given, path, sizeof given) == 0)
        return -1;
    /* INVALID_FILE_ATTRIBUTES */
    if (GetFileAttributesA(given) == 0xFFFFFFFFul)
        return -1;
    /* a short name (PROGRA~1) as the name it stands for: a path is said
       ONE way, and what is asked with such a name is refused */
    said = GetLongPathNameA(given, full, sizeof full);
    if (said == 0 || said >= sizeof full)
        memcpy(full, given, sizeof full);
    length = strlen(full);
    for (i = 0; i < length; i++)
        if (full[i] == '\\')
            full[i] = '/';
    while (length > 3 && full[length - 1] == '/')
        full[--length] = 0;
    if (length == 0 || length + 1 > room)
        return -1;
    memcpy(out, full, length + 1);
    return (int)length;
}

/* MOVEFILE_REPLACE_EXISTING: rename() of this system refuses where a file
 * of the new name is there */
int dazy_host_replace(const char* from, const char* to)
{
    return MoveFileExA(from, to, 1ul) != 0 ? 0 : -1;
}

/* what lies under a user's profile is that user's to read */
int dazy_host_private(const char* path)
{
    (void)path;
    return 0;
}

#endif
