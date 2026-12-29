# needs: python
# (run.sh names the book's directory in DAZY_BOOK; the status is said too)
python3 -I "$DAZY_BOOK/tools/names.py" dev-sample.xml; echo "status $?"
