"""Small CPU-friendly reproduction: SGD logistic regression on a sklearn toy dataset.
Reads a JSON config path from argv[1]; prints a metrics JSON as the last stdout line."""
import json, sys
cfg = json.load(open(sys.argv[1]))
from sklearn.datasets import load_digits, load_iris
from sklearn.linear_model import SGDClassifier
from sklearn.model_selection import train_test_split
LOADERS = {"digits": load_digits, "iris": load_iris}
ds = LOADERS[cfg["dataset"]]()                       # KeyError here = real config error
X, y = ds.data, ds.target
X = X / (X.max() or 1)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, random_state=cfg["seed"])
clf = SGDClassifier(loss="log_loss", learning_rate="constant", eta0=float(cfg["lr"]),
                    max_iter=int(cfg.get("epochs", 20)), tol=None, random_state=cfg["seed"])
clf.fit(Xtr, ytr)
print(json.dumps({"accuracy": round(float(clf.score(Xte, yte)), 4), "train_accuracy": round(float(clf.score(Xtr, ytr)), 4)}))
